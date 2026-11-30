import { useRef, useState, type ChangeEvent } from "react";
import { AlertCircle, CheckCircle2, Download, FileSpreadsheet, Loader2, Upload } from "lucide-react";
import { price, type Product } from "./catalog";
import { useI18n } from "./i18n";
import type { PanelShop } from "./panel";
import { usePanelAction } from "./PanelForm";
import { slugify, uniqueSlug } from "./slug";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

interface ParsedRow {
  line: number;
  item?: Product;
  error?: string;
}

const SAMPLE_CSV = [
  "nombre,tipo,precio,precio_anterior,categoria,duracion,stock,descripcion,disponible,imagen",
  "\"Camiseta algodón\",product,18.00,22.00,Básicos,,15,\"Algodón 100% peinado\",si,",
  "\"Manicura en gel\",service,20.00,,Manicura,45,,\"Limado y esmaltado semipermanente\",si,",
  "\"Pastel de zanahoria\",product,28.00,,Pasteles,,5,\"Con cobertura de queso crema\",si,",
].join("\n");

/** Minimal RFC 4180 CSV parser supporting UTF-8 BOM and comma or semicolon delimiters (Excel exports). */
function parseCsvRows(rawText: string): string[][] {
  const text = rawText.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const firstLine = text.split("\n")[0] ?? "";
  const delimiter = (firstLine.split(";").length > firstLine.split(",").length) ? ";" : ",";

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n") {
      row.push(cell);
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== "")) rows.push(row);
  return rows;
}

function normalizeHeader(h: string): string {
  return h
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "_");
}

function parseMoneyCents(raw: string): number | null {
  const cleaned = raw.trim().replace(/[$€£,\s]/g, (m) => (m === "," ? "." : ""));
  if (!cleaned) return 0;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 0 || num > 999999.99) return null;
  return Math.round(num * 100);
}

function parseBool(raw: string, fallback = true): boolean {
  const v = raw.trim().toLowerCase();
  if (!v) return fallback;
  if (["0", "no", "false", "f", "n"].includes(v)) return false;
  if (["1", "si", "sí", "yes", "true", "t", "y"].includes(v)) return true;
  return fallback;
}

function parseCatalogCsv(text: string, existingSlugs: string[], en: boolean): ParsedRow[] {
  const rows = parseCsvRows(text);
  if (rows.length < 2) return [];

  const headers = rows[0].map(normalizeHeader);
  const col = (...aliases: string[]) => headers.findIndex((h) => aliases.includes(h));

  const idxName = col("nombre", "name", "titulo", "title", "producto", "item");
  const idxSlug = col("slug", "enlace", "link");
  const idxKind = col("tipo", "kind", "type");
  const idxPrice = col("precio", "price", "precio_usd");
  const idxCompare = col("precio_anterior", "compare_at", "precio_tachado", "compare_at_price");
  const idxCategory = col("categoria", "category");
  const idxDuration = col("duracion", "duration", "duration_minutes", "minutos");
  const idxStock = col("stock", "inventario", "cantidad", "unidades");
  const idxDesc = col("descripcion", "description");
  const idxAvail = col("disponible", "available");
  const idxImage = col("imagen", "image", "image_url", "foto");

  if (idxName === -1) {
    return [{
      line: 1,
      error: en
        ? 'Missing required "name" (or "nombre") column in CSV header.'
        : 'Falta la columna obligatoria "nombre" (o "name") en el encabezado del CSV.',
    }];
  }

  const used = [...existingSlugs];
  const parsed: ParsedRow[] = [];

  for (let i = 1; i < rows.length && parsed.length < 200; i++) {
    const r = rows[i];
    const get = (idx: number) => (idx >= 0 && idx < r.length ? r[idx].trim() : "");
    const name = get(idxName).slice(0, 120);
    if (!name) {
      parsed.push({ line: i + 1, error: en ? "Missing name" : "Falta el nombre" });
      continue;
    }
    const rawKind = get(idxKind).toLowerCase();
    const kind: "product" | "service" = (rawKind === "service" || rawKind === "servicio") ? "service" : "product";

    const priceCents = parseMoneyCents(get(idxPrice));
    if (priceCents === null) {
      parsed.push({ line: i + 1, error: en ? `Invalid price for "${name}"` : `Precio inválido para "${name}"` });
      continue;
    }
    const compareAtCents = parseMoneyCents(get(idxCompare));
    if (compareAtCents === null) {
      parsed.push({ line: i + 1, error: en ? `Invalid compare-at price for "${name}"` : `Precio anterior inválido para "${name}"` });
      continue;
    }

    let durationMinutes = 0;
    if (kind === "service") {
      const dur = Number.parseInt(get(idxDuration), 10);
      durationMinutes = Number.isFinite(dur) && dur >= 1 && dur <= 1440 ? dur : 30;
    }

    let stock: number | null = null;
    const rawStock = get(idxStock);
    if (kind === "product" && rawStock !== "") {
      const s = Number.parseInt(rawStock, 10);
      if (!Number.isFinite(s) || s < 0 || s > 999999) {
        parsed.push({ line: i + 1, error: en ? `Invalid stock for "${name}"` : `Stock inválido para "${name}"` });
        continue;
      }
      stock = s;
    }

    const imageUrl = get(idxImage);
    if (imageUrl && !imageUrl.startsWith("https://")) {
      parsed.push({ line: i + 1, error: en ? `Image URL must start with https:// for "${name}"` : `La URL de imagen debe empezar con https:// para "${name}"` });
      continue;
    }

    const baseSlug = slugify(get(idxSlug) || name) || `item-${i}`;
    const slug = uniqueSlug(baseSlug, used);
    used.push(slug);

    parsed.push({
      line: i + 1,
      item: {
        slug,
        name,
        kind,
        durationMinutes,
        priceCents,
        compareAtCents,
        category: get(idxCategory).slice(0, 40),
        description: get(idxDesc).slice(0, 2000),
        available: parseBool(get(idxAvail), true),
        stock,
        artwork: "",
        imageUrl,
        gallery: [],
        position: 0,
        hidden: false,
        options: [],
      },
    });
  }
  return parsed;
}

export function PanelCatalogImport({
  shop,
  open,
  onOpenChange,
}: {
  shop: PanelShop;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { locale } = useI18n();
  const en = locale === "en";
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState<ParsedRow[]>([]);
  const { run, pending } = usePanelAction();

  const validItems = rows.map((r) => r.item).filter((x): x is Product => Boolean(x));
  const errorRows = rows.filter((r) => r.error);

  function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === "string" ? reader.result : "";
      setRows(parseCatalogCsv(text, shop.products.map((p) => p.slug), en));
    };
    reader.readAsText(file);
  }

  function downloadTemplate() {
    const blob = new Blob(["\uFEFF" + SAMPLE_CSV], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "vitrina-catalogo.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function importNow() {
    if (validItems.length === 0 || pending) return;
    const ok = await run(
      { action: "importar-items", shopSlug: shop.slug, items: validItems },
      en ? `${validItems.length} items imported` : `${validItems.length} fichas importadas`,
    );
    if (ok) {
      setRows([]);
      setFileName("");
      if (fileRef.current) fileRef.current.value = "";
      onOpenChange(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col gap-5 overflow-y-auto p-6 sm:max-w-lg">
        <div className="grid gap-1 text-left">
          <SheetTitle className="flex items-center gap-2">
            <FileSpreadsheet className="size-5 text-brand-ink" />
            {en ? "Import catalog from CSV" : "Importar catálogo desde CSV"}
          </SheetTitle>
          <SheetDescription>
            {en
              ? "Upload a CSV file (exported from Excel or Google Sheets) to add up to 200 products or services at once."
              : "Subí un archivo CSV (exportado desde Excel o Google Sheets) para agregar hasta 200 productos o servicios de una vez."}
          </SheetDescription>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-muted/40 p-3.5">
          <div className="grid gap-0.5 text-xs">
            <span className="font-medium text-foreground">{en ? "Need a starting format?" : "¿Necesitás el formato base?"}</span>
            <span className="text-muted-foreground">
              {en ? "Columns: name, kind, price, category, duration, stock, description" : "Columnas: nombre, tipo, precio, categoria, duracion, stock, descripcion"}
            </span>
          </div>
          <Button type="button" variant="outline" size="sm" className="rounded-full" onClick={downloadTemplate}>
            <Download className="size-3.5" /> {en ? "Download CSV template" : "Descargar plantilla"}
          </Button>
        </div>

        <label className={cn(
          "grid cursor-pointer justify-items-center gap-2 rounded-2xl border-2 border-dashed bg-card px-5 py-8 text-center transition hover:border-foreground/30 hover:bg-muted/30",
          fileName && "border-success/50 bg-success/5",
        )}>
          <Upload className="size-6 text-muted-foreground" />
          <span className="text-sm font-medium">
            {fileName || (en ? "Click to choose a .csv file" : "Hacé clic para elegir un archivo .csv")}
          </span>
          <span className="text-xs text-muted-foreground">
            {en ? "Supports UTF-8 CSV from Excel & Google Sheets (comma or semicolon)" : "Compatible con CSV UTF-8 de Excel y Google Sheets (coma o punto y coma)"}
          </span>
          <input ref={fileRef} type="file" accept=".csv,text/csv" className="sr-only" onChange={handleFile} />
        </label>

        {rows.length > 0 && (
          <div className="grid gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="gap-1 border-emerald-300 bg-emerald-50 text-emerald-800">
                <CheckCircle2 className="size-3.5" />
                {validItems.length} {en ? "ready to import" : "listas para importar"}
              </Badge>
              {errorRows.length > 0 && (
                <Badge variant="outline" className="gap-1 border-destructive/40 bg-destructive/10 text-destructive">
                  <AlertCircle className="size-3.5" />
                  {errorRows.length} {en ? "skipped with errors" : "omitidas con error"}
                </Badge>
              )}
            </div>

            {errorRows.length > 0 && (
              <ul className="grid max-h-28 gap-1 overflow-y-auto rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">
                {errorRows.slice(0, 10).map((r) => (
                  <li key={r.line}>
                    {en ? "Row" : "Fila"} {r.line}: {r.error}
                  </li>
                ))}
              </ul>
            )}

            {validItems.length > 0 && (
              <div className="max-h-60 overflow-y-auto rounded-xl border">
                <ul className="divide-y text-sm">
                  {validItems.slice(0, 30).map((item) => (
                    <li key={item.slug} className="flex items-center justify-between gap-3 px-3 py-2">
                      <div className="min-w-0">
                        <p className="truncate font-medium">{item.name}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {item.kind === "service"
                            ? `${en ? "Service" : "Servicio"} · ${item.durationMinutes} min`
                            : (en ? "Product" : "Producto")}
                          {item.category ? ` · ${item.category}` : ""}
                          {item.stock != null ? ` · Stock: ${item.stock}` : ""}
                        </p>
                      </div>
                      <span className="shrink-0 font-mono text-xs font-medium">
                        {price(item.priceCents, locale, shop.currency)}
                      </span>
                    </li>
                  ))}
                </ul>
                {validItems.length > 30 && (
                  <p className="border-t bg-muted/40 px-3 py-1.5 text-center text-xs text-muted-foreground">
                    +{validItems.length - 30} {en ? "more items" : "fichas más"}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        <div className="mt-auto flex items-center justify-end gap-2 border-t pt-4">
          <Button type="button" variant="ghost" className="rounded-full" onClick={() => onOpenChange(false)}>
            {en ? "Cancel" : "Cancelar"}
          </Button>
          <Button type="button" className="rounded-full px-5" disabled={validItems.length === 0 || pending} onClick={() => void importNow()}>
            {pending && <Loader2 className="animate-spin" />}
            {en ? `Import ${validItems.length} items` : `Importar ${validItems.length} fichas`}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
