'use client';

import { useEffect, useRef, useState } from 'react';
import JsBarcode from 'jsbarcode';
import { jsPDF } from 'jspdf';
import { Download, X } from 'lucide-react';
import { formatRupiah } from '@erp/shared';

export interface BarcodeLabelItem {
  sku: string;
  nama: string;
  hargaJual: number;
  qty: number;
}

function BarcodeSvg({ value }: { value: string }) {
  const ref = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    if (!ref.current || !value) return;
    try {
      JsBarcode(ref.current, value, {
        format: 'CODE128',
        width: 1.5,
        height: 32,
        displayValue: false,
        margin: 0,
      });
    } catch {
      // ignore invalid barcode value
    }
  }, [value]);

  return <svg ref={ref} className="mx-auto max-w-full" />;
}

export function BarcodePrintModal({
  title,
  items,
  onClose,
}: {
  title: string;
  items: BarcodeLabelItem[];
  onClose: () => void;
}) {
  const [repeatByQty, setRepeatByQty] = useState(true);
  const [downloading, setDownloading] = useState(false);

  const printableLabels = items.flatMap((item) => {
    const count = repeatByQty ? Math.max(1, item.qty) : 1;
    return Array.from({ length: count }, (_, idx) => ({ ...item, key: `${item.sku}-${idx}` }));
  });

  const handleDownloadPdf = () => {
    if (printableLabels.length === 0) return;
    setDownloading(true);
    try {
      const doc = new jsPDF({
        orientation: 'landscape',
        unit: 'mm',
        format: [40, 19],
      });

      const barcodeCache = new Map<string, string>();
      const getBarcodePng = (sku: string) => {
        const cached = barcodeCache.get(sku);
        if (cached) return cached;
        const canvas = document.createElement('canvas');
        JsBarcode(canvas, sku || '-', {
          format: 'CODE128',
          width: 2,
          height: 50,
          displayValue: false,
          margin: 0,
        });
        const dataUrl = canvas.toDataURL('image/png');
        barcodeCache.set(sku, dataUrl);
        return dataUrl;
      };

      printableLabels.forEach((lbl, idx) => {
        if (idx > 0) {
          doc.addPage([40, 19], 'landscape');
        }

        // Nama barang (top, centered, bold 6pt)
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6);
        const fittedName = doc.splitTextToSize(lbl.nama || '-', 38)[0] ?? '';
        doc.text(fittedName, 20, 2.8, { align: 'center' });

        // Barcode PNG (35mm x 7.5mm centered)
        try {
          const png = getBarcodePng(lbl.sku);
          doc.addImage(png, 'PNG', 2.5, 3.6, 35, 7.5);
        } catch {
          // ignore invalid barcode value
        }

        // SKU (centered, 6pt)
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6);
        doc.text(`SKU: ${lbl.sku}`, 20, 13.0, { align: 'center' });

        // Harga Jual (centered, bold 8pt)
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.text(formatRupiah(lbl.hargaJual), 20, 16.5, { align: 'center' });
      });

      const safeTitle = title.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'barcode';
      const stamp = new Date().toISOString().slice(0, 10);
      doc.save(`barcode_${safeTitle}_${stamp}.pdf`);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-4xl flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-6 py-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Cetak Barcode: {title}</h3>
            <p className="text-xs text-slate-500">
              Total {printableLabels.length} label siap cetak · Ukuran thermal 40mm × 19mm (1 label / halaman).
            </p>
          </div>
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={repeatByQty}
                onChange={(e) => setRepeatByQty(e.target.checked)}
              />
              Sesuai Qty ({items.reduce((a, b) => a + Math.max(1, b.qty), 0)} label)
            </label>
            <button
              onClick={handleDownloadPdf}
              disabled={downloading || printableLabels.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-950 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5 text-amber-300" />
              {downloading ? 'Membuat PDF...' : 'Download Barcode PDF'}
            </button>
            <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          <div id="barcode-print-grid" className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
            {printableLabels.map((lbl) => (
              <div
                key={lbl.key}
                className="label rounded-xl border border-dashed border-slate-300 bg-white p-3 text-center"
              >
                <div className="nama truncate text-xs font-semibold text-slate-900">{lbl.nama}</div>
                <BarcodeSvg value={lbl.sku} />
                <div className="sku mt-0.5 font-mono text-[10px] text-slate-600">
                  SKU: {lbl.sku}
                </div>
                <div className="harga mt-0.5 text-xs font-bold text-slate-900">
                  {formatRupiah(lbl.hargaJual)}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
