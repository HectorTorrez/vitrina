package main

import (
	"fmt"
	"slices"
	"strings"
	"time"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

func errOutsideHorizonFor(days int) error {
	return validationError(fmt.Sprintf("Elegí una fecha dentro de los próximos %d días", days))
}

func validatedHours(hours []dayHours) ([]dayHours, error) {
	if len(hours) == 0 {
		return []dayHours{}, nil
	}
	if len(hours) != 7 {
		return nil, validationError("Indicá el horario de los siete días")
	}
	open := false
	result := make([]dayHours, 7)
	for i, day := range hours {
		rawBlocks := day.Blocks
		if len(rawBlocks) == 0 {
			o, c := strings.TrimSpace(day.Open), strings.TrimSpace(day.Close)
			if o == "" && c == "" {
				continue
			}
			rawBlocks = []timeBlock{{Open: o, Close: c}}
		}
		if len(rawBlocks) > maxBlocksPerDay {
			return nil, validationError("Podés definir hasta 4 bloques horarios por día")
		}
		clean := make([]timeBlock, 0, len(rawBlocks))
		for _, b := range rawBlocks {
			b.Open, b.Close = strings.TrimSpace(b.Open), strings.TrimSpace(b.Close)
			if b.Open == "" && b.Close == "" {
				continue
			}
			if !clockPattern.MatchString(b.Open) || !clockPattern.MatchString(b.Close) || b.Open >= b.Close {
				return nil, validationError("Cada día abierto necesita una hora de apertura anterior a la de cierre")
			}
			clean = append(clean, b)
		}
		if len(clean) == 0 {
			continue
		}
		slices.SortFunc(clean, func(a, b timeBlock) int {
			return strings.Compare(a.Open, b.Open)
		})
		for j := 1; j < len(clean); j++ {
			if clean[j].Open < clean[j-1].Close {
				return nil, validationError("Los bloques horarios de un mismo día no pueden superponerse")
			}
		}
		entry := dayHours{
			Open:  clean[0].Open,
			Close: clean[len(clean)-1].Close,
		}
		if len(clean) > 1 {
			entry.Blocks = clean
		}
		result[i], open = entry, true
	}
	if !open {
		return []dayHours{}, nil
	}
	return result, nil
}

func openSlotsForSchedule(taken []reservation, hours []dayHours, buffer, leadTime, duration time.Duration, date time.Time, loc *time.Location, now time.Time) []time.Time {
	if len(hours) != 7 {
		return nil
	}
	blocks := hours[date.Weekday()].intervals()
	if len(blocks) == 0 {
		return nil
	}
	dateStr := date.Format(localDate)
	at := func(clock string) time.Time {
		t, _ := time.ParseInLocation(localMinute, dateStr+"T"+clock, loc)
		return t
	}
	earliest := now.Add(leadTime)
	var slots []time.Time
	for _, b := range blocks {
		opens, closes := at(b.Open), at(b.Close)
		for start := opens; !start.Add(duration).After(closes); start = start.Add(slotStep) {
			if start.Before(earliest) {
				continue
			}
			end := start.Add(duration)
			free := true
			for _, r := range taken {
				if r.StartsAt.Before(end.Add(buffer)) && r.EndsAt.Add(buffer).After(start) {
					free = false
					break
				}
			}
			if free {
				slots = append(slots, start)
			}
		}
	}
	return slots
}

func dayBounds(hours []dayHours, date time.Time, loc *time.Location) (time.Time, time.Time, bool) {
	if len(hours) != 7 {
		return time.Time{}, time.Time{}, false
	}
	blocks := hours[date.Weekday()].intervals()
	if len(blocks) == 0 {
		return time.Time{}, time.Time{}, false
	}
	dateStr := date.Format(localDate)
	first, _ := time.ParseInLocation(localMinute, dateStr+"T"+blocks[0].Open, loc)
	last, _ := time.ParseInLocation(localMinute, dateStr+"T"+blocks[len(blocks)-1].Close, loc)
	return first, last, true
}

func dayIsOpen(s shop, service product, date time.Time) bool {
	if slices.Contains(s.BlockedDates, date.Format(localDate)) {
		return false
	}
	if len(s.Hours) == 7 && len(s.Hours[date.Weekday()].intervals()) > 0 {
		return true
	}
	for _, m := range s.activeStaffForService(service.Slug) {
		if h := staffHours(s, m); len(h) == 7 && len(h[date.Weekday()].intervals()) > 0 {
			return true
		}
	}
	return false
}

func staffHours(s shop, m staffMember) []dayHours {
	if len(m.Hours) == 7 {
		return m.Hours
	}
	return s.Hours
}

func openSlots(db *gorm.DB, s shop, service product, date time.Time, now time.Time, staffID string, excludeBookingID uint) ([]time.Time, error) {
	if len(s.Hours) != 7 {
		return nil, nil
	}
	dateStr := date.Format(localDate)
	if slices.Contains(s.BlockedDates, dateStr) {
		return nil, nil
	}
	loc := s.location()
	buf := s.bookingBuffer()
	lead := s.bookingLeadTime()
	duration := time.Duration(service.DurationMinutes) * time.Minute
	eligible := s.activeStaffForService(service.Slug)

	if len(eligible) == 0 {
		if staffID != "" {
			return nil, validationError("Elegí un especialista disponible")
		}
		opens, closes, ok := dayBounds(s.Hours, date, loc)
		if !ok {
			return nil, nil
		}
		var taken []reservation
		q := db.Select("starts_at", "ends_at").
			Where("shop_slug = ? AND cancelled_at IS NULL", s.Slug).
			Where(clause.Lt{Column: "starts_at", Value: closes.Add(buf)}, clause.Gt{Column: "ends_at", Value: opens.Add(-buf)})
		if excludeBookingID != 0 {
			q = q.Where("id <> ?", excludeBookingID)
		}
		if err := q.Order("starts_at").Find(&taken).Error; err != nil {
			return nil, err
		}
		return openSlotsForSchedule(taken, s.Hours, buf, lead, duration, date, loc, now), nil
	}

	if staffID != "" {
		var member staffMember
		found := false
		for _, m := range eligible {
			if m.ID == staffID {
				member, found = m, true
				break
			}
		}
		if !found {
			return nil, validationError("Elegí un especialista disponible")
		}
		hrs := staffHours(s, member)
		opens, closes, ok := dayBounds(hrs, date, loc)
		if !ok {
			return nil, nil
		}
		var taken []reservation
		q := db.Select("starts_at", "ends_at").
			Where("shop_slug = ? AND staff_id = ? AND cancelled_at IS NULL", s.Slug, member.ID).
			Where(clause.Lt{Column: "starts_at", Value: closes.Add(buf)}, clause.Gt{Column: "ends_at", Value: opens.Add(-buf)})
		if excludeBookingID != 0 {
			q = q.Where("id <> ?", excludeBookingID)
		}
		if err := q.Order("starts_at").Find(&taken).Error; err != nil {
			return nil, err
		}
		return openSlotsForSchedule(taken, hrs, buf, lead, duration, date, loc, now), nil
	}

	var minOpen, maxClose time.Time
	for _, m := range eligible {
		o, c, ok := dayBounds(staffHours(s, m), date, loc)
		if !ok {
			continue
		}
		if minOpen.IsZero() || o.Before(minOpen) {
			minOpen = o
		}
		if maxClose.IsZero() || c.After(maxClose) {
			maxClose = c
		}
	}
	if minOpen.IsZero() {
		return nil, nil
	}
	var allTaken []reservation
	q := db.Select("staff_id", "starts_at", "ends_at").
		Where("shop_slug = ? AND cancelled_at IS NULL", s.Slug).
		Where(clause.Lt{Column: "starts_at", Value: maxClose.Add(buf)}, clause.Gt{Column: "ends_at", Value: minOpen.Add(-buf)})
	if excludeBookingID != 0 {
		q = q.Where("id <> ?", excludeBookingID)
	}
	if err := q.Order("starts_at").Find(&allTaken).Error; err != nil {
		return nil, err
	}
	byStaff := make(map[string][]reservation, len(eligible))
	for _, r := range allTaken {
		byStaff[r.StaffID] = append(byStaff[r.StaffID], r)
	}
	seen := make(map[int64]bool)
	var union []time.Time
	for _, m := range eligible {
		for _, slot := range openSlotsForSchedule(byStaff[m.ID], staffHours(s, m), buf, lead, duration, date, loc, now) {
			k := slot.Unix()
			if !seen[k] {
				seen[k] = true
				union = append(union, slot)
			}
		}
	}
	slices.SortFunc(union, func(a, b time.Time) int {
		return a.Compare(b)
	})
	return union, nil
}

func pickAvailableStaff(tx *gorm.DB, s shop, service product, start time.Time, preferredStaffID string, excludeBookingID uint, now time.Time) (staffMember, bool, error) {
	eligible := s.activeStaffForService(service.Slug)
	if len(eligible) == 0 {
		if preferredStaffID != "" {
			return staffMember{}, false, validationError("Elegí un especialista disponible")
		}
		slots, err := openSlots(tx, s, service, start, now, "", excludeBookingID)
		if err != nil {
			return staffMember{}, false, err
		}
		for _, slot := range slots {
			if slot.Equal(start) {
				return staffMember{}, true, nil
			}
		}
		return staffMember{}, false, nil
	}
	if preferredStaffID != "" {
		slots, err := openSlots(tx, s, service, start, now, preferredStaffID, excludeBookingID)
		if err != nil {
			return staffMember{}, false, err
		}
		for _, slot := range slots {
			if slot.Equal(start) {
				m, _ := s.findStaff(preferredStaffID)
				return m, true, nil
			}
		}
		return staffMember{}, false, nil
	}
	loc := s.location()
	dayStart, _ := time.ParseInLocation(localDate, start.In(loc).Format(localDate), loc)
	dayEnd := dayStart.AddDate(0, 0, 1)
	var dayRows []reservation
	q := tx.Select("staff_id").Where("shop_slug = ? AND cancelled_at IS NULL AND starts_at >= ? AND starts_at < ?", s.Slug, dayStart, dayEnd)
	if excludeBookingID != 0 {
		q = q.Where("id <> ?", excludeBookingID)
	}
	_ = q.Find(&dayRows).Error
	counts := make(map[string]int, len(eligible))
	for _, row := range dayRows {
		counts[row.StaffID]++
	}
	var chosen staffMember
	found := false
	bestCount := -1
	for _, m := range eligible {
		slots, err := openSlots(tx, s, service, start, now, m.ID, excludeBookingID)
		if err != nil {
			return staffMember{}, false, err
		}
		ok := false
		for _, slot := range slots {
			if slot.Equal(start) {
				ok = true
				break
			}
		}
		if ok && (!found || counts[m.ID] < bestCount) {
			chosen, found, bestCount = m, true, counts[m.ID]
		}
	}
	return chosen, found, nil
}

func bookableDate(input string, now time.Time, loc *time.Location, horizonDays int) (time.Time, error) {
	if loc == nil {
		loc = shopZone
	}
	if horizonDays <= 0 {
		horizonDays = bookingHorizonDays
	}
	date, err := time.ParseInLocation(localDate, input, loc)
	if err != nil {
		return date, errOutsideHorizonFor(horizonDays)
	}
	today, _ := time.ParseInLocation(localDate, now.In(loc).Format(localDate), loc)
	if date.Before(today) || date.After(today.AddDate(0, 0, horizonDays)) {
		return date, errOutsideHorizonFor(horizonDays)
	}
	return date, nil
}
