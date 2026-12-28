import { Controller, Get, Query, Req } from '@nestjs/common';
import type { AuthUser } from '@erp/shared';
import { PrismaService } from '../prisma/prisma.service';

interface InventoryValRaw {
  total_stok: bigint | number | string | null;
  total_nilai_beli: bigint | number | string | null;
  total_nilai_jual: bigint | number | string | null;
}

interface ChartPointRaw {
  tgl: Date | string;
  total: bigint | number | string | null;
}

interface KategoriStokRaw {
  kategori: string;
  total_stok: bigint | number | string | null;
}

interface TopProductRaw {
  nama_barang: string;
  total_terjual: bigint | number | string | null;
  total_revenue: bigint | number | string | null;
}

function isAdminOrOwner(user?: AuthUser): boolean {
  const role = user?.roleName?.toLowerCase() ?? '';
  return role === 'admin' || role === 'owner' || role === 'superadmin';
}

@Controller('inventarisasi/dashboard')
export class DashboardController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async index(
    @Req() req: { user?: AuthUser },
    @Query('branchId') branchId = '1',
    @Query('period') period = '7',
  ) {
    const bId = Number(branchId) || 1;
    const days = Math.min(30, Math.max(7, Number(period) || 7));
    const canViewHargaBeli = isAdminOrOwner(req.user);

    const now = new Date();
    const firstDayMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
    const lastDayObj = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    const lastDayMonth = `${lastDayObj.getFullYear()}-${String(lastDayObj.getMonth() + 1).padStart(2, '0')}-${String(lastDayObj.getDate()).padStart(2, '0')}`;

    const prevMonthStartObj = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const prevMonthEndObj = new Date(now.getFullYear(), now.getMonth(), 0);
    const prevStart = prevMonthStartObj.toISOString().slice(0, 10);
    const prevEnd = prevMonthEndObj.toISOString().slice(0, 10);

    const chartStartObj = new Date(Date.now() - (days - 1) * 24 * 60 * 60 * 1000);
    const chartStart = chartStartObj.toISOString().slice(0, 10);
    const chartEnd = now.toISOString().slice(0, 10);

    const [
      totalBarang,
      invAgg,
      pembelianBulan,
      penjualanBulan,
      prevPembelianBulan,
      prevPenjualanBulan,
      barangStokRendah,
      stokKritisCount,
      pembelianPending,
      penjualanPending,
      salesChartRaw,
      buyChartRaw,
      stokPerKategoriRaw,
      lowStockItems,
      topProductsRaw,
      recentActivities,
    ] = await Promise.all([
      this.prisma.barang.count({ where: { branchId: bId, hidden: false } }),
      this.prisma.$queryRawUnsafe<InventoryValRaw[]>(
        `SELECT
          COALESCE(SUM(stok), 0) AS total_stok,
          COALESCE(SUM(CASE WHEN stok > 0 THEN stok * COALESCE(harga_beli, 0) ELSE 0 END), 0) AS total_nilai_beli,
          COALESCE(SUM(CASE WHEN stok > 0 THEN stok * harga_jual ELSE 0 END), 0) AS total_nilai_jual
         FROM barang
         WHERE branch_id = ? AND hidden = 0`,
        bId,
      ),
      this.prisma.$queryRawUnsafe<{ total: bigint | number | string | null }[]>(
        `SELECT COALESCE(SUM(total), 0) AS total FROM pembelian
         WHERE branch_id = ? AND DATE(tanggal) BETWEEN ? AND ?`,
        bId, firstDayMonth, lastDayMonth,
      ),
      this.prisma.$queryRawUnsafe<{ total: bigint | number | string | null }[]>(
        `SELECT COALESCE(SUM(total), 0) AS total FROM riwayat_penjualan
         WHERE branch_id = ? AND verifikasi = 1 AND DATE(tanggal) BETWEEN ? AND ?`,
        bId, firstDayMonth, lastDayMonth,
      ),
      this.prisma.$queryRawUnsafe<{ total: bigint | number | string | null }[]>(
        `SELECT COALESCE(SUM(total), 0) AS total FROM pembelian
         WHERE branch_id = ? AND DATE(tanggal) BETWEEN ? AND ?`,
        bId, prevStart, prevEnd,
      ),
      this.prisma.$queryRawUnsafe<{ total: bigint | number | string | null }[]>(
        `SELECT COALESCE(SUM(total), 0) AS total FROM riwayat_penjualan
         WHERE branch_id = ? AND DATE(tanggal) BETWEEN ? AND ?`,
        bId, prevStart, prevEnd,
      ),
      this.prisma.barang.count({ where: { branchId: bId, hidden: false, stok: { lt: 10 } } }),
      this.prisma.barang.count({ where: { branchId: bId, hidden: false, stok: { lt: 5 } } }),
      this.prisma.pembelian.count({ where: { branchId: bId, statusVerifikasi: 'pending' } }),
      this.prisma.riwayatPenjualan.count({ where: { branchId: bId, verifikasi: 0 } }),
      this.prisma.$queryRawUnsafe<ChartPointRaw[]>(
        `SELECT DATE(tanggal) AS tgl, COALESCE(SUM(total), 0) AS total
         FROM riwayat_penjualan
         WHERE branch_id = ? AND verifikasi = 1 AND DATE(tanggal) BETWEEN ? AND ?
         GROUP BY DATE(tanggal)`,
        bId, chartStart, chartEnd,
      ),
      this.prisma.$queryRawUnsafe<ChartPointRaw[]>(
        `SELECT DATE(tanggal) AS tgl, COALESCE(SUM(total), 0) AS total
         FROM pembelian
         WHERE branch_id = ? AND DATE(tanggal) BETWEEN ? AND ?
         GROUP BY DATE(tanggal)`,
        bId, chartStart, chartEnd,
      ),
      this.prisma.$queryRawUnsafe<KategoriStokRaw[]>(
        `SELECT COALESCE(k.nama, 'Tanpa Kategori') AS kategori, COALESCE(SUM(b.stok), 0) AS total_stok
         FROM barang b
         LEFT JOIN barang_kategori bk ON bk.barang_id = b.id
         LEFT JOIN kategori k ON k.id = bk.kategori_id
         WHERE b.branch_id = ? AND b.hidden = 0 AND b.stok > 0
         GROUP BY k.id, k.nama
         ORDER BY total_stok DESC
         LIMIT 8`,
        bId,
      ),
      this.prisma.barang.findMany({
        where: { branchId: bId, hidden: false, stok: { lt: 10 } },
        select: { id: true, sku: true, nama: true, stok: true },
        orderBy: [{ stok: 'asc' }, { nama: 'asc' }],
        take: 10,
      }),
      this.prisma.$queryRawUnsafe<TopProductRaw[]>(
        `SELECT dp.nama_barang, SUM(dp.qty) AS total_terjual, SUM(dp.subtotal) AS total_revenue
         FROM detail_penjualan dp
         INNER JOIN riwayat_penjualan rp ON rp.id = dp.riwayat_id
         WHERE dp.branch_id = ? AND DATE(rp.tanggal) BETWEEN ? AND ?
         GROUP BY dp.nama_barang
         ORDER BY total_terjual DESC
         LIMIT 10`,
        bId, firstDayMonth, lastDayMonth,
      ),
      this.prisma.barangLog.findMany({
        where: { barang: { branchId: bId } },
        include: {
          barang: { select: { id: true, nama: true, sku: true } },
          user: { select: { id: true, username: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
    ]);

    const toDateKey = (v: Date | string) =>
      v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10);

    const salesMap = new Map(salesChartRaw.map((r) => [toDateKey(r.tgl), Number(r.total ?? 0)]));
    const buyMap = new Map(buyChartRaw.map((r) => [toDateKey(r.tgl), Number(r.total ?? 0)]));

    const chartDaily: { tanggal: string; label: string; penjualan: number; pembelian: number }[] = [];
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
      const iso = d.toISOString().slice(0, 10);
      chartDaily.push({
        tanggal: iso,
        label: `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`,
        penjualan: salesMap.get(iso) ?? 0,
        pembelian: buyMap.get(iso) ?? 0,
      });
    }

    const alerts: {
      type: 'warning' | 'info' | 'danger';
      title: string;
      message: string;
      href: string;
    }[] = [];

    if (stokKritisCount > 0) {
      alerts.push({
        type: 'warning',
        title: 'Stok Kritis',
        message: `${stokKritisCount} barang memiliki stok di bawah 5 unit`,
        href: '/inventarisasi/barang',
      });
    }
    if (pembelianPending > 0) {
      alerts.push({
        type: 'info',
        title: 'Pembelian Pending',
        message: `${pembelianPending} faktur pembelian menunggu verifikasi`,
        href: '/inventarisasi/pembelian',
      });
    }
    if (penjualanPending > 0) {
      alerts.push({
        type: 'info',
        title: 'Penjualan Pending',
        message: `${penjualanPending} transaksi penjualan menunggu verifikasi`,
        href: '/inventarisasi/penjualan',
      });
    }

    return {
      summary: {
        totalBarang,
        totalStok: Number(invAgg[0]?.total_stok ?? 0),
        ...(canViewHargaBeli
          ? { nilaiInventoriBeli: Number(invAgg[0]?.total_nilai_beli ?? 0) }
          : {}),
        nilaiInventoriJual: Number(invAgg[0]?.total_nilai_jual ?? 0),
        pembelianBulanIni: Number(pembelianBulan[0]?.total ?? 0),
        penjualanBulanIni: Number(penjualanBulan[0]?.total ?? 0),
        prevPembelianBulanLalu: Number(prevPembelianBulan[0]?.total ?? 0),
        prevPenjualanBulanLalu: Number(prevPenjualanBulan[0]?.total ?? 0),
        barangStokRendah,
        pembelianPending,
        penjualanPending,
      },
      alerts,
      chartDaily,
      stokPerKategori: stokPerKategoriRaw.map((r) => ({
        kategori: r.kategori,
        totalStok: Number(r.total_stok ?? 0),
      })),
      lowStockItems,
      topProducts: topProductsRaw.map((r) => ({
        namaBarang: r.nama_barang,
        totalTerjual: Number(r.total_terjual ?? 0),
        totalRevenue: Number(r.total_revenue ?? 0),
      })),
      recentActivities: recentActivities.map((a) => ({
        id: a.id,
        aksi: a.aksi,
        keterangan: a.keterangan,
        stokAwal: a.stokAwal,
        stokAkhir: a.stokAkhir,
        createdAt: a.createdAt,
        barangNama: a.barang?.nama ?? '-',
        username: a.user?.username ?? '-',
      })),
    };
  }
}
