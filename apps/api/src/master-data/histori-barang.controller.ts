import { BadRequestException, Controller, Get, Header, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { RequirePermissions } from '../common/decorators/permissions.decorator';

interface DailyMovementRaw {
  tanggal: Date | string;
  pembelian_qty: bigint | number | string | null;
  pembelian_nilai: bigint | number | string | null;
  penjualan_qty: bigint | number | string | null;
  penjualan_nilai: bigint | number | string | null;
  barang_masuk_qty: bigint | number | string | null;
  barang_masuk_nilai: bigint | number | string | null;
  barang_keluar_qty: bigint | number | string | null;
  barang_keluar_nilai: bigint | number | string | null;
  penyesuaian_qty: bigint | number | string | null;
  penyesuaian_nilai: bigint | number | string | null;
}

interface StockTotalRaw {
  total: bigint | number | string | null;
}

interface DetailBarangRaw {
  barang_id: bigint | number;
  barang_nama: string;
  sku: string;
  stok_saat_ini: bigint | number;
  harga_jual: bigint | number | string;
  pembelian: bigint | number | string | null;
  penjualan: bigint | number | string | null;
  barang_masuk: bigint | number | string | null;
  barang_keluar: bigint | number | string | null;
  penyesuaian: bigint | number | string | null;
  nilai_pembelian: bigint | number | string | null;
  nilai_penjualan: bigint | number | string | null;
  nilai_barang_masuk: bigint | number | string | null;
  nilai_barang_keluar: bigint | number | string | null;
  nilai_penyesuaian: bigint | number | string | null;
}

function toIsoDate(val: Date | string): string {
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  return String(val).slice(0, 10);
}

@RequirePermissions('view_laporan', 'view_barang')
@Controller('inventarisasi/histori-barang')
export class HistoriBarangController {
  constructor(private readonly prisma: PrismaService) {}

  private async buildDailyLedger(branchId: number, startDate: string, endDate: string) {
    const query = `
      SELECT
        tanggal_transaksi AS tanggal,
        SUM(pembelian_qty) AS pembelian_qty,
        SUM(pembelian_nilai) AS pembelian_nilai,
        SUM(penjualan_qty) AS penjualan_qty,
        SUM(penjualan_nilai) AS penjualan_nilai,
        SUM(barang_masuk_qty) AS barang_masuk_qty,
        SUM(barang_masuk_nilai) AS barang_masuk_nilai,
        SUM(barang_keluar_qty) AS barang_keluar_qty,
        SUM(barang_keluar_nilai) AS barang_keluar_nilai,
        SUM(penyesuaian_qty) AS penyesuaian_qty,
        SUM(penyesuaian_nilai) AS penyesuaian_nilai
      FROM (
        SELECT
          DATE(p.tanggal) AS tanggal_transaksi,
          SUM(pd.qty) AS pembelian_qty,
          SUM(pd.qty * COALESCE(pd.harga_jual, b.harga_jual)) AS pembelian_nilai,
          0 AS penjualan_qty,
          0 AS penjualan_nilai,
          0 AS barang_masuk_qty,
          0 AS barang_masuk_nilai,
          0 AS barang_keluar_qty,
          0 AS barang_keluar_nilai,
          0 AS penyesuaian_qty,
          0 AS penyesuaian_nilai
        FROM pembelian_detail pd
        INNER JOIN pembelian p ON pd.pembelian_id = p.id
        INNER JOIN barang b ON pd.barang_id = b.id
        WHERE p.status_verifikasi = 'disetujui'
          AND b.branch_id = ?
          AND b.hidden = 0
          AND DATE(p.tanggal) BETWEEN ? AND ?
        GROUP BY DATE(p.tanggal)

        UNION ALL

        SELECT
          DATE(rp.tanggal) AS tanggal_transaksi,
          0 AS pembelian_qty,
          0 AS pembelian_nilai,
          SUM(dp.qty) AS penjualan_qty,
          SUM(dp.qty * dp.harga_jual) AS penjualan_nilai,
          0 AS barang_masuk_qty,
          0 AS barang_masuk_nilai,
          0 AS barang_keluar_qty,
          0 AS barang_keluar_nilai,
          0 AS penyesuaian_qty,
          0 AS penyesuaian_nilai
        FROM detail_penjualan dp
        INNER JOIN riwayat_penjualan rp ON dp.riwayat_id = rp.id
        WHERE rp.verifikasi = 1
          AND rp.branch_id = ?
          AND DATE(rp.tanggal) BETWEEN ? AND ?
        GROUP BY DATE(rp.tanggal)

        UNION ALL

        SELECT
          DATE(r.tanggal) AS tanggal_transaksi,
          0 AS pembelian_qty,
          0 AS pembelian_nilai,
          0 AS penjualan_qty,
          0 AS penjualan_nilai,
          SUM(rd.qty_return) AS barang_masuk_qty,
          SUM(rd.qty_return * b.harga_jual) AS barang_masuk_nilai,
          0 AS barang_keluar_qty,
          0 AS barang_keluar_nilai,
          0 AS penyesuaian_qty,
          0 AS penyesuaian_nilai
        FROM return_details rd
        INNER JOIN returns r ON rd.return_id = r.id
        INNER JOIN barang b ON rd.barang_id = b.id
        WHERE r.status_verifikasi = 'disetujui'
          AND r.status_barang = 'dijual_kembali'
          AND b.branch_id = ?
          AND b.hidden = 0
          AND DATE(r.tanggal) BETWEEN ? AND ?
        GROUP BY DATE(r.tanggal)

        UNION ALL

        SELECT
          DATE(rs.tanggal) AS tanggal_transaksi,
          0 AS pembelian_qty,
          0 AS pembelian_nilai,
          0 AS penjualan_qty,
          0 AS penjualan_nilai,
          0 AS barang_masuk_qty,
          0 AS barang_masuk_nilai,
          SUM(rs.jumlah) AS barang_keluar_qty,
          SUM(rs.jumlah * b.harga_jual) AS barang_keluar_nilai,
          0 AS penyesuaian_qty,
          0 AS penyesuaian_nilai
        FROM retur_supplier rs
        INNER JOIN barang b ON rs.barang_id = b.id
        WHERE rs.status = 'approved'
          AND b.branch_id = ?
          AND b.hidden = 0
          AND DATE(rs.tanggal) BETWEEN ? AND ?
        GROUP BY DATE(rs.tanggal)

        UNION ALL

        SELECT
          DATE(so.tanggal) AS tanggal_transaksi,
          0 AS pembelian_qty,
          0 AS pembelian_nilai,
          0 AS penjualan_qty,
          0 AS penjualan_nilai,
          0 AS barang_masuk_qty,
          0 AS barang_masuk_nilai,
          0 AS barang_keluar_qty,
          0 AS barang_keluar_nilai,
          SUM(bl.stok_akhir - bl.stok_awal) AS penyesuaian_qty,
          SUM((bl.stok_akhir - bl.stok_awal) * b.harga_jual) AS penyesuaian_nilai
        FROM stok_opname so
        INNER JOIN barang_log bl
          ON bl.aksi IN ('adjustment', 'stok_opname')
          AND bl.keterangan LIKE CONCAT('%', so.nama_opname, '%')
        INNER JOIN barang b ON bl.barang_id = b.id
        WHERE so.status = 'approved'
          AND b.branch_id = ?
          AND b.hidden = 0
          AND DATE(so.tanggal) BETWEEN ? AND ?
        GROUP BY DATE(so.tanggal)

        UNION ALL

        SELECT
          DATE(bl.created_at) AS tanggal_transaksi,
          0 AS pembelian_qty,
          0 AS pembelian_nilai,
          0 AS penjualan_qty,
          0 AS penjualan_nilai,
          0 AS barang_masuk_qty,
          0 AS barang_masuk_nilai,
          0 AS barang_keluar_qty,
          0 AS barang_keluar_nilai,
          SUM(bl.stok_akhir - bl.stok_awal) AS penyesuaian_qty,
          SUM((bl.stok_akhir - bl.stok_awal) * b.harga_jual) AS penyesuaian_nilai
        FROM barang_log bl
        INNER JOIN barang b ON bl.barang_id = b.id
        WHERE bl.aksi = 'edit_barang'
          AND bl.stok_akhir != bl.stok_awal
          AND b.branch_id = ?
          AND b.hidden = 0
          AND bl.created_at IS NOT NULL
          AND DATE(bl.created_at) BETWEEN ? AND ?
        GROUP BY DATE(bl.created_at)
      ) AS combined
      GROUP BY tanggal_transaksi
      ORDER BY tanggal_transaksi DESC
    `;

    const [rawRows, qtyRes, nilaiRes] = await Promise.all([
      this.prisma.$queryRawUnsafe<DailyMovementRaw[]>(
        query,
        branchId, startDate, endDate,
        branchId, startDate, endDate,
        branchId, startDate, endDate,
        branchId, startDate, endDate,
        branchId, startDate, endDate,
        branchId, startDate, endDate,
      ),
      this.prisma.$queryRawUnsafe<StockTotalRaw[]>(
        'SELECT COALESCE(SUM(stok), 0) AS total FROM barang WHERE branch_id = ? AND stok > 0 AND hidden = 0',
        branchId,
      ),
      this.prisma.$queryRawUnsafe<StockTotalRaw[]>(
        'SELECT COALESCE(SUM(stok * harga_jual), 0) AS total FROM barang WHERE branch_id = ? AND stok > 0 AND hidden = 0',
        branchId,
      ),
    ]);

    const stokSekarangQty = Number(qtyRes[0]?.total ?? 0);
    const stokSekarangNilai = Number(nilaiRes[0]?.total ?? 0);

    const rows = rawRows.map((r) => ({
      tanggal: toIsoDate(r.tanggal),
      stokAwal: 0,
      stokAwalNilai: 0,
      barangAwalQty: 0,
      barangAwalNilai: 0,
      pembelianQty: Number(r.pembelian_qty ?? 0),
      pembelianNilai: Number(r.pembelian_nilai ?? 0),
      penjualanQty: Number(r.penjualan_qty ?? 0),
      penjualanNilai: Number(r.penjualan_nilai ?? 0),
      barangMasukQty: Number(r.barang_masuk_qty ?? 0),
      barangMasukNilai: Number(r.barang_masuk_nilai ?? 0),
      barangKeluarQty: Number(r.barang_keluar_qty ?? 0),
      barangKeluarNilai: Number(r.barang_keluar_nilai ?? 0),
      penyesuaianQty: Number(r.penyesuaian_qty ?? 0),
      penyesuaianNilai: Number(r.penyesuaian_nilai ?? 0),
      stokAkhir: 0,
      stokAkhirNilai: 0,
    }));

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      if (i === 0) {
        row.stokAkhir = stokSekarangQty;
        row.stokAkhirNilai = stokSekarangNilai;
      } else {
        row.stokAkhir = rows[i - 1].stokAwal;
        row.stokAkhirNilai = rows[i - 1].stokAwalNilai;
      }

      row.stokAwal =
        row.stokAkhir -
        row.pembelianQty +
        row.penjualanQty -
        row.barangMasukQty +
        row.barangKeluarQty -
        row.penyesuaianQty;

      row.stokAwalNilai =
        row.stokAkhirNilai -
        row.pembelianNilai +
        row.penjualanNilai -
        row.barangMasukNilai +
        row.barangKeluarNilai -
        row.penyesuaianNilai;
    }

    return {
      branchId,
      startDate,
      endDate,
      stokSekarangQty,
      stokSekarangNilai,
      totalDays: rows.length,
      data: rows,
    };
  }

  @Get()
  async index(
    @Query('branchId') branchId = '1',
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    const end = endDate || new Date().toISOString().slice(0, 10);
    const start =
      startDate ||
      new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    return this.buildDailyLedger(Number(branchId) || 1, start, end);
  }

  @Get('detail-barang')
  async detailBarang(
    @Query('branchId') branchId?: string,
    @Query('tanggal') tanggal?: string,
  ) {
    if (!branchId || !tanggal) {
      throw new BadRequestException('Parameter branchId dan tanggal wajib diisi');
    }
    const bId = Number(branchId);
    const query = `
      SELECT
        barang_id,
        barang_nama,
        sku,
        stok_saat_ini,
        harga_jual,
        SUM(pembelian) AS pembelian,
        SUM(penjualan) AS penjualan,
        SUM(barang_masuk) AS barang_masuk,
        SUM(barang_keluar) AS barang_keluar,
        SUM(penyesuaian) AS penyesuaian,
        SUM(nilai_pembelian) AS nilai_pembelian,
        SUM(nilai_penjualan) AS nilai_penjualan,
        SUM(nilai_barang_masuk) AS nilai_barang_masuk,
        SUM(nilai_barang_keluar) AS nilai_barang_keluar,
        SUM(nilai_penyesuaian) AS nilai_penyesuaian
      FROM (
        SELECT
          b.id AS barang_id,
          b.nama AS barang_nama,
          b.sku,
          b.stok AS stok_saat_ini,
          b.harga_jual,
          SUM(pd.qty) AS pembelian,
          0 AS penjualan,
          0 AS barang_masuk,
          0 AS barang_keluar,
          0 AS penyesuaian,
          SUM(pd.qty * COALESCE(pd.harga_jual, b.harga_jual)) AS nilai_pembelian,
          0 AS nilai_penjualan,
          0 AS nilai_barang_masuk,
          0 AS nilai_barang_keluar,
          0 AS nilai_penyesuaian
        FROM pembelian_detail pd
        INNER JOIN pembelian p ON pd.pembelian_id = p.id
        INNER JOIN barang b ON pd.barang_id = b.id
        WHERE p.status_verifikasi = 'disetujui'
          AND b.branch_id = ?
          AND DATE(p.tanggal) = ?
          AND b.hidden = 0
        GROUP BY b.id, b.nama, b.sku, b.stok, b.harga_jual

        UNION ALL

        SELECT
          b.id AS barang_id,
          b.nama AS barang_nama,
          b.sku,
          b.stok AS stok_saat_ini,
          b.harga_jual,
          0 AS pembelian,
          SUM(dp.qty) AS penjualan,
          0 AS barang_masuk,
          0 AS barang_keluar,
          0 AS penyesuaian,
          0 AS nilai_pembelian,
          SUM(dp.qty * dp.harga_jual) AS nilai_penjualan,
          0 AS nilai_barang_masuk,
          0 AS nilai_barang_keluar,
          0 AS nilai_penyesuaian
        FROM detail_penjualan dp
        INNER JOIN riwayat_penjualan rp ON dp.riwayat_id = rp.id
        INNER JOIN barang b ON dp.sku = b.sku AND b.branch_id = rp.branch_id
        WHERE rp.verifikasi = 1
          AND rp.branch_id = ?
          AND DATE(rp.tanggal) = ?
          AND b.hidden = 0
        GROUP BY b.id, b.nama, b.sku, b.stok, b.harga_jual

        UNION ALL

        SELECT
          b.id AS barang_id,
          b.nama AS barang_nama,
          b.sku,
          b.stok AS stok_saat_ini,
          b.harga_jual,
          0 AS pembelian,
          0 AS penjualan,
          SUM(rd.qty_return) AS barang_masuk,
          0 AS barang_keluar,
          0 AS penyesuaian,
          0 AS nilai_pembelian,
          0 AS nilai_penjualan,
          SUM(rd.qty_return * b.harga_jual) AS nilai_barang_masuk,
          0 AS nilai_barang_keluar,
          0 AS nilai_penyesuaian
        FROM return_details rd
        INNER JOIN returns r ON rd.return_id = r.id
        INNER JOIN barang b ON rd.barang_id = b.id
        WHERE r.status_verifikasi = 'disetujui'
          AND r.status_barang = 'dijual_kembali'
          AND b.branch_id = ?
          AND DATE(r.tanggal) = ?
          AND b.hidden = 0
        GROUP BY b.id, b.nama, b.sku, b.stok, b.harga_jual

        UNION ALL

        SELECT
          b.id AS barang_id,
          b.nama AS barang_nama,
          b.sku,
          b.stok AS stok_saat_ini,
          b.harga_jual,
          0 AS pembelian,
          0 AS penjualan,
          0 AS barang_masuk,
          SUM(rs.jumlah) AS barang_keluar,
          0 AS penyesuaian,
          0 AS nilai_pembelian,
          0 AS nilai_penjualan,
          0 AS nilai_barang_masuk,
          SUM(rs.jumlah * b.harga_jual) AS nilai_barang_keluar,
          0 AS nilai_penyesuaian
        FROM retur_supplier rs
        INNER JOIN barang b ON rs.barang_id = b.id
        WHERE rs.status = 'approved'
          AND b.branch_id = ?
          AND DATE(rs.tanggal) = ?
          AND b.hidden = 0
        GROUP BY b.id, b.nama, b.sku, b.stok, b.harga_jual

        UNION ALL

        SELECT
          b.id AS barang_id,
          b.nama AS barang_nama,
          b.sku,
          b.stok AS stok_saat_ini,
          b.harga_jual,
          0 AS pembelian,
          0 AS penjualan,
          0 AS barang_masuk,
          0 AS barang_keluar,
          SUM(bl.stok_akhir - bl.stok_awal) AS penyesuaian,
          0 AS nilai_pembelian,
          0 AS nilai_penjualan,
          0 AS nilai_barang_masuk,
          0 AS nilai_barang_keluar,
          SUM((bl.stok_akhir - bl.stok_awal) * b.harga_jual) AS nilai_penyesuaian
        FROM stok_opname so
        INNER JOIN barang_log bl
          ON bl.aksi IN ('adjustment', 'stok_opname')
          AND bl.keterangan LIKE CONCAT('%', so.nama_opname, '%')
        INNER JOIN barang b ON bl.barang_id = b.id
        WHERE so.status = 'approved'
          AND b.branch_id = ?
          AND DATE(so.tanggal) = ?
          AND b.hidden = 0
        GROUP BY b.id, b.nama, b.sku, b.stok, b.harga_jual

        UNION ALL

        SELECT
          b.id AS barang_id,
          b.nama AS barang_nama,
          b.sku,
          b.stok AS stok_saat_ini,
          b.harga_jual,
          0 AS pembelian,
          0 AS penjualan,
          0 AS barang_masuk,
          0 AS barang_keluar,
          SUM(bl.stok_akhir - bl.stok_awal) AS penyesuaian,
          0 AS nilai_pembelian,
          0 AS nilai_penjualan,
          0 AS nilai_barang_masuk,
          0 AS nilai_barang_keluar,
          SUM((bl.stok_akhir - bl.stok_awal) * b.harga_jual) AS nilai_penyesuaian
        FROM barang_log bl
        INNER JOIN barang b ON bl.barang_id = b.id
        WHERE bl.aksi = 'edit_barang'
          AND bl.stok_akhir != bl.stok_awal
          AND b.branch_id = ?
          AND bl.created_at IS NOT NULL
          AND DATE(bl.created_at) = ?
          AND b.hidden = 0
        GROUP BY b.id, b.nama, b.sku, b.stok, b.harga_jual
      ) AS combined
      GROUP BY barang_id, barang_nama, sku, stok_saat_ini, harga_jual
      ORDER BY barang_nama ASC
    `;

    const rows = await this.prisma.$queryRawUnsafe<DetailBarangRaw[]>(
      query,
      bId, tanggal,
      bId, tanggal,
      bId, tanggal,
      bId, tanggal,
      bId, tanggal,
      bId, tanggal,
    );

    return {
      tanggal,
      total: rows.length,
      data: rows.map((r) => ({
        barangId: Number(r.barang_id),
        barangNama: r.barang_nama,
        sku: r.sku,
        stokSaatIni: Number(r.stok_saat_ini),
        hargaJual: Number(r.harga_jual),
        pembelian: Number(r.pembelian ?? 0),
        penjualan: Number(r.penjualan ?? 0),
        barangMasuk: Number(r.barang_masuk ?? 0),
        barangKeluar: Number(r.barang_keluar ?? 0),
        penyesuaian: Number(r.penyesuaian ?? 0),
        nilaiPembelian: Number(r.nilai_pembelian ?? 0),
        nilaiPenjualan: Number(r.nilai_penjualan ?? 0),
        nilaiBarangMasuk: Number(r.nilai_barang_masuk ?? 0),
        nilaiBarangKeluar: Number(r.nilai_barang_keluar ?? 0),
        nilaiPenyesuaian: Number(r.nilai_penyesuaian ?? 0),
      })),
    };
  }

  @Get('export')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  async exportCsv(
    @Res() res: Response,
    @Query('branchId') branchId = '1',
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    const end = endDate || new Date().toISOString().slice(0, 10);
    const start =
      startDate ||
      new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const ledger = await this.buildDailyLedger(Number(branchId) || 1, start, end);

    const header =
      'Tanggal,Stok Awal,Nilai Stok Awal,Pembelian Qty,Pembelian Nilai,Penjualan Qty,Penjualan Nilai,Barang Masuk Qty,Barang Masuk Nilai,Barang Keluar Qty,Barang Keluar Nilai,Penyesuaian Qty,Penyesuaian Nilai,Stok Akhir,Nilai Stok Akhir\n';
    const lines = ledger.data.map((r) =>
      [
        r.tanggal,
        r.stokAwal,
        r.stokAwalNilai,
        r.pembelianQty,
        r.pembelianNilai,
        r.penjualanQty,
        r.penjualanNilai,
        r.barangMasukQty,
        r.barangMasukNilai,
        r.barangKeluarQty,
        r.barangKeluarNilai,
        r.penyesuaianQty,
        r.penyesuaianNilai,
        r.stokAkhir,
        r.stokAkhirNilai,
      ].join(','),
    );

    res.setHeader(
      'Content-Disposition',
      `attachment; filename="histori-barang-${start}-${end}.csv"`,
    );
    res.send('\uFEFF' + header + lines.join('\n'));
  }
}
