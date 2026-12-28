-- Clean ERP Schema (excluding Produksi & WooCommerce Sync)
SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS `activity_logs`;
CREATE TABLE `activity_logs` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `username` varchar(100) NOT NULL,
  `role` varchar(50) NOT NULL,
  `action` varchar(255) NOT NULL,
  `method` varchar(10) NOT NULL,
  `ip_address` varchar(64) DEFAULT NULL,
  `user_agent` text,
  `status_code` int(3) NOT NULL DEFAULT '200',
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `username_role` (`username`,`role`),
  KEY `action` (`action`)
) ENGINE=InnoDB AUTO_INCREMENT=9052 DEFAULT CHARSET=utf8mb4;

DROP TABLE IF EXISTS `akumulasi_keuangan`;
CREATE TABLE `akumulasi_keuangan` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `tanggal` date NOT NULL,
  `branch_id` int(11) NOT NULL DEFAULT '1',
  `uang_awal` decimal(15,2) NOT NULL DEFAULT '0.00',
  `is_uang_awal_manual` tinyint(1) NOT NULL DEFAULT '0',
  `pembelian` decimal(15,2) NOT NULL DEFAULT '0.00',
  `penjualan_marketplace` decimal(15,2) NOT NULL DEFAULT '0.00',
  `penjualan_bank` decimal(15,2) DEFAULT '0.00',
  `penjualan_nonbank` decimal(15,2) DEFAULT '0.00',
  `penjualan_edc_transfer` decimal(15,2) NOT NULL DEFAULT '0.00',
  `cash_in` decimal(15,2) NOT NULL DEFAULT '0.00',
  `cash_out` decimal(15,2) NOT NULL DEFAULT '0.00',
  `pengeluaran` decimal(15,2) NOT NULL DEFAULT '0.00',
  `retur_konsumen` decimal(15,2) NOT NULL DEFAULT '0.00',
  `retur_supplier` decimal(15,2) NOT NULL DEFAULT '0.00' COMMENT 'Total retur supplier yang approved',
  `pemasukan` decimal(15,2) NOT NULL DEFAULT '0.00',
  `uang_akhir` decimal(15,2) NOT NULL DEFAULT '0.00',
  `created_at` datetime DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_tanggal_branch` (`tanggal`,`branch_id`),
  KEY `idx_tanggal` (`tanggal`),
  KEY `idx_branch` (`branch_id`)
) ENGINE=InnoDB AUTO_INCREMENT=505 DEFAULT CHARSET=utf8mb4;

DROP TABLE IF EXISTS `bank_jenis`;
CREATE TABLE `bank_jenis` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `nama_jenis` varchar(100) NOT NULL,
  `kategori` enum('bank','non-bank') DEFAULT 'bank',
  `deskripsi` text,
  `warna_badge` varchar(20) DEFAULT 'primary' COMMENT 'Warna badge bootstrap: primary, success, danger, warning, info, secondary',
  `status` tinyint(1) DEFAULT '1',
  `created_at` datetime DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4;

DROP TABLE IF EXISTS `banks`;
CREATE TABLE `banks` (
  `id` int(11) unsigned NOT NULL AUTO_INCREMENT,
  `nama_bank` varchar(100) NOT NULL,
  `jenis` varchar(100) NOT NULL COMMENT 'Jenis bank dari tabel bank_jenis',
  `no_rekening` varchar(50) NOT NULL,
  `atas_nama` varchar(100) NOT NULL,
  `status` tinyint(1) NOT NULL DEFAULT '1',
  `branch_id` int(11) unsigned DEFAULT NULL,
  `plant_id` int(11) unsigned DEFAULT NULL,
  `created_at` datetime DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `jenis` (`jenis`),
  KEY `status` (`status`),
  KEY `idx_branch` (`branch_id`),
  KEY `idx_plant` (`plant_id`),
  KEY `idx_jenis` (`jenis`)
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb4;

DROP TABLE IF EXISTS `barang`;
CREATE TABLE `barang` (
  `id` int(11) unsigned NOT NULL AUTO_INCREMENT,
  `branch_id` int(11) unsigned NOT NULL,
  `jenis_barang` enum('master','variasi','single') NOT NULL DEFAULT 'single',
  `parent_id` int(11) unsigned DEFAULT NULL,
  `msku` varchar(20) NOT NULL,
  `sku` varchar(20) NOT NULL,
  `nama` varchar(150) NOT NULL,
  `kategori_id` int(11) unsigned DEFAULT NULL COMMENT 'Deprecated - use barang_kategori pivot table instead',
  `jenis_id` int(11) unsigned NOT NULL,
  `supplier_id` int(11) unsigned DEFAULT NULL,
  `sku_supplier` varchar(100) DEFAULT NULL,
  `warna_id` int(11) unsigned DEFAULT NULL,
  `ukuran_id` int(11) unsigned DEFAULT NULL,
  `deskripsi` text,
  `berat` int(11) NOT NULL DEFAULT '500',
  `panjang` int(11) NOT NULL DEFAULT '40',
  `lebar` int(11) NOT NULL DEFAULT '30',
  `tinggi` int(11) NOT NULL DEFAULT '10',
  `tags` varchar(255) DEFAULT NULL,
  `harga_jual` decimal(15,2) NOT NULL DEFAULT '0.00',
  `harga_beli` bigint(20) DEFAULT NULL,
  `foto` varchar(255) DEFAULT NULL,
  `stok` int(11) NOT NULL DEFAULT '0',
  `hidden` tinyint(1) NOT NULL DEFAULT '0',
  `created_at` datetime DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL,
  `photo_links` text COMMENT 'JSON array of Google Drive photo links for content creators',
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_branch_sku` (`branch_id`,`sku`),
  KEY `barang_parent_id_foreign` (`parent_id`),
  KEY `barang_kategori_id_foreign` (`kategori_id`),
  KEY `barang_jenis_id_foreign` (`jenis_id`),
  KEY `barang_supplier_id_foreign` (`supplier_id`),
  KEY `barang_warna_id_foreign` (`warna_id`),
  KEY `barang_ukuran_id_foreign` (`ukuran_id`),
  CONSTRAINT `barang_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `barang_jenis_id_foreign` FOREIGN KEY (`jenis_id`) REFERENCES `jenis` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `barang_parent_id_foreign` FOREIGN KEY (`parent_id`) REFERENCES `barang` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `barang_supplier_id_foreign` FOREIGN KEY (`supplier_id`) REFERENCES `supplier` (`id`) ON DELETE CASCADE ON UPDATE SET NULL,
  CONSTRAINT `barang_ukuran_id_foreign` FOREIGN KEY (`ukuran_id`) REFERENCES `ukuran` (`id`) ON DELETE SET NULL ON UPDATE SET NULL,
  CONSTRAINT `barang_warna_id_foreign` FOREIGN KEY (`warna_id`) REFERENCES `warna` (`id`) ON DELETE CASCADE ON UPDATE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=22744 DEFAULT CHARSET=utf8mb4;

DROP TABLE IF EXISTS `barang_kategori`;
CREATE TABLE `barang_kategori` (
  `id` int(11) unsigned NOT NULL AUTO_INCREMENT,
  `barang_id` int(11) unsigned NOT NULL,
  `kategori_id` int(11) unsigned NOT NULL,
  `created_at` datetime DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `barang_kategori_kategori_id_foreign` (`kategori_id`),
  KEY `barang_id_kategori_id` (`barang_id`,`kategori_id`),
  CONSTRAINT `barang_kategori_barang_id_foreign` FOREIGN KEY (`barang_id`) REFERENCES `barang` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `barang_kategori_kategori_id_foreign` FOREIGN KEY (`kategori_id`) REFERENCES `kategori` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=29272 DEFAULT CHARSET=utf8mb4;

DROP TABLE IF EXISTS `barang_log`;
CREATE TABLE `barang_log` (
  `id` int(11) unsigned NOT NULL AUTO_INCREMENT,
  `barang_id` int(11) unsigned NOT NULL,
  `aksi` varchar(50) NOT NULL,
  `keterangan` text,
  `stok_awal` int(11) NOT NULL DEFAULT '0',
  `stok_akhir` int(11) NOT NULL DEFAULT '0',
  `user_id` int(20) unsigned DEFAULT NULL,
  `created_at` datetime DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `barang_log_barang_id_foreign` (`barang_id`),
  KEY `barang_log_user_id_foreign` (`user_id`),
  CONSTRAINT `barang_log_barang_id_foreign` FOREIGN KEY (`barang_id`) REFERENCES `barang` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `barang_log_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=174081 DEFAULT CHARSET=utf8mb4;

DROP TABLE IF EXISTS `barang_serial`;
CREATE TABLE `barang_serial` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `barang_id` int(11) unsigned NOT NULL,
  `branch_id` int(11) unsigned NOT NULL,
  `serial_number` varchar(60) NOT NULL,
  `status` enum('tersedia','terjual','hilang','dibatalkan') NOT NULL DEFAULT 'tersedia',
  `validasi` tinyint(1) NOT NULL DEFAULT '1' COMMENT '1=baru/belum dikonfirmasi opname, 2=sudah dikonfirmasi opname',
  `sumber` enum('migrasi','pembelian','penjualan','opname','retur','lainnya') DEFAULT 'pembelian',
  `pembelian_id` int(11) unsigned DEFAULT NULL,
  `pembelian_detail_id` int(11) unsigned DEFAULT NULL,
  `riwayat_id` int(11) unsigned DEFAULT NULL COMMENT 'untuk revert penjualan',
  `stok_opname_id` int(11) unsigned DEFAULT NULL,
  `hilang_at` datetime DEFAULT NULL,
  `harga_beli` decimal(15,2) NOT NULL DEFAULT '0.00',
  `tanggal_masuk` date DEFAULT NULL,
  `created_by` int(11) unsigned DEFAULT NULL,
  `updated_by` int(11) unsigned DEFAULT NULL,
  `created_at` datetime DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_barang_serial_number` (`serial_number`),
  KEY `idx_barang_serial_barang_id` (`barang_id`),
  KEY `idx_barang_serial_branch_id` (`branch_id`),
  KEY `idx_barang_serial_status` (`status`),
  KEY `idx_barang_serial_validasi` (`validasi`),
  KEY `idx_barang_serial_riwayat_id` (`riwayat_id`),
  KEY `idx_barang_serial_barang_status` (`barang_id`,`status`)
) ENGINE=InnoDB AUTO_INCREMENT=18937 DEFAULT CHARSET=utf8mb4;

DROP TABLE IF EXISTS `branches`;
CREATE TABLE `branches` (
  `id` int(20) unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  `address` text,
  PRIMARY KEY (`id`),
  UNIQUE KEY `name` (`name`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4;

DROP TABLE IF EXISTS `bukti_pembayaran`;
CREATE TABLE `bukti_pembayaran` (
  `id` int(20) unsigned NOT NULL AUTO_INCREMENT,
  `pembayaran_ongkos_id` int(20) unsigned NOT NULL,
  `file_path` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `file_type` enum('image','pdf') COLLATE utf8mb4_unicode_ci NOT NULL,
  `original_filename` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `file_size` int(11) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_pembayaran` (`pembayaran_ongkos_id`),
  CONSTRAINT `bukti_pembayaran_ibfk_1` FOREIGN KEY (`pembayaran_ongkos_id`) REFERENCES `pembayaran_ongkos` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TABLE IF EXISTS `cash_in_transactions`;
CREATE TABLE `cash_in_transactions` (
  `id` int(11) unsigned NOT NULL AUTO_INCREMENT,
  `branch_id` int(11) unsigned NOT NULL,
  `tanggal` date NOT NULL,
  `bank_id` int(11) unsigned NOT NULL,
  `bank_jenis_id` int(11) unsigned NOT NULL,
  `jumlah` decimal(15,2) NOT NULL DEFAULT '0.00',
  `keterangan` text,
  `created_by` int(11) unsigned DEFAULT NULL,
  `created_at` datetime DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `branch_id` (`branch_id`),
  KEY `bank_id` (`bank_id`),
  KEY `bank_jenis_id` (`bank_jenis_id`),
  KEY `tanggal` (`tanggal`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

DROP TABLE IF EXISTS `cash_out_transactions`;
CREATE TABLE `cash_out_transactions` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `tanggal` date NOT NULL,
  `branch_id` int(11) NOT NULL DEFAULT '1',
  `bank_id` int(11) DEFAULT NULL,
  `bank_jenis_id` int(11) DEFAULT NULL,
  `bank_tujuan_id` int(11) DEFAULT NULL,
  `keterangan` varchar(255) NOT NULL,
  `jumlah` decimal(15,2) NOT NULL DEFAULT '0.00',
  `kategori` varchar(100) DEFAULT NULL,
  `created_by` int(11) DEFAULT NULL,
  `created_at` datetime DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_tanggal` (`tanggal`),
  KEY `idx_branch` (`branch_id`),
  KEY `idx_bank_id` (`bank_id`),
  KEY `idx_bank_jenis_id` (`bank_jenis_id`),
  KEY `idx_bank_tujuan` (`bank_tujuan_id`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COMMENT='Transaksi penarikan uang/cash out';

DROP TABLE IF EXISTS `chat_messages`;
CREATE TABLE `chat_messages` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `room_id` int(10) unsigned NOT NULL,
  `user_id` int(10) unsigned NOT NULL,
  `message` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `attachment_path` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `is_deleted` tinyint(1) DEFAULT '0',
  PRIMARY KEY (`id`),
  KEY `user_id` (`user_id`),
  KEY `idx_room_created` (`room_id`,`created_at`),
  CONSTRAINT `chat_messages_ibfk_1` FOREIGN KEY (`room_id`) REFERENCES `chat_rooms` (`id`) ON DELETE CASCADE,
  CONSTRAINT `chat_messages_ibfk_2` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=42 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TABLE IF EXISTS `chat_participants`;
CREATE TABLE `chat_participants` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `room_id` int(10) unsigned NOT NULL,
  `user_id` int(10) unsigned NOT NULL,
  `joined_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_participant` (`room_id`,`user_id`),
  KEY `user_id` (`user_id`),
  CONSTRAINT `chat_participants_ibfk_1` FOREIGN KEY (`room_id`) REFERENCES `chat_rooms` (`id`) ON DELETE CASCADE,
  CONSTRAINT `chat_participants_ibfk_2` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TABLE IF EXISTS `chat_read_status`;
CREATE TABLE `chat_read_status` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `room_id` int(10) unsigned NOT NULL,
  `user_id` int(10) unsigned NOT NULL,
  `last_read_message_id` int(10) unsigned DEFAULT NULL,
  `last_read_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_read_status` (`room_id`,`user_id`),
  KEY `user_id` (`user_id`),
  KEY `last_read_message_id` (`last_read_message_id`),
  CONSTRAINT `chat_read_status_ibfk_1` FOREIGN KEY (`room_id`) REFERENCES `chat_rooms` (`id`) ON DELETE CASCADE,
  CONSTRAINT `chat_read_status_ibfk_2` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `chat_read_status_ibfk_3` FOREIGN KEY (`last_read_message_id`) REFERENCES `chat_messages` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=16 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TABLE IF EXISTS `chat_rooms`;
CREATE TABLE `chat_rooms` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `type` enum('channel','direct') COLLATE utf8mb4_unicode_ci DEFAULT 'channel',
  `description` text COLLATE utf8mb4_unicode_ci,
  `created_by` int(10) unsigned DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `is_active` tinyint(1) DEFAULT '1',
  PRIMARY KEY (`id`),
  KEY `created_by` (`created_by`),
  CONSTRAINT `chat_rooms_ibfk_1` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TABLE IF EXISTS `detail_penjualan`;
CREATE TABLE `detail_penjualan` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `riwayat_id` int(11) NOT NULL,
  `sku` varchar(50) NOT NULL,
  `nama_barang` varchar(255) NOT NULL,
  `harga_jual` decimal(15,2) NOT NULL,
  `qty` int(11) NOT NULL,
  `diskon` decimal(15,2) NOT NULL DEFAULT '0.00',
  `subtotal` decimal(15,2) NOT NULL,
  `created_at` datetime DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL,
  `branch_id` int(11) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_branch_riwayat` (`branch_id`,`riwayat_id`),
  KEY `idx_sku_branch` (`sku`,`branch_id`)
) ENGINE=InnoDB AUTO_INCREMENT=121666 DEFAULT CHARSET=utf8mb4;

DROP TABLE IF EXISTS `jenis`;
CREATE TABLE `jenis` (
  `id` int(11) unsigned NOT NULL AUTO_INCREMENT,
  `nama` varchar(100) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=12 DEFAULT CHARSET=utf8mb4;

DROP TABLE IF EXISTS `kategori`;
CREATE TABLE `kategori` (
  `id` int(11) unsigned NOT NULL AUTO_INCREMENT,
  `nama` varchar(100) NOT NULL,
  `woocommerce_id` int(11) DEFAULT NULL COMMENT 'ID kategori dari WooCommerce',
  `kode_fdc` varchar(50) DEFAULT NULL,
  `kode_bigseller` varchar(50) DEFAULT NULL,
  `kode_tiktok` varchar(50) DEFAULT NULL,
  `kode_shopee` varchar(50) DEFAULT NULL,
  `created_at` datetime DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `nama` (`nama`)
) ENGINE=InnoDB AUTO_INCREMENT=47 DEFAULT CHARSET=utf8mb4;

DROP TABLE IF EXISTS `keranjang_penjualan`;
CREATE TABLE `keranjang_penjualan` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `tanggal` date NOT NULL,
  `sumber` varchar(50) NOT NULL DEFAULT 'Manual',
  `order_id` varchar(50) DEFAULT NULL,
  `sku` varchar(50) NOT NULL,
  `nama_barang` varchar(255) NOT NULL,
  `harga_jual` decimal(15,2) NOT NULL,
  `qty` int(11) NOT NULL,
  `diskon` decimal(15,2) NOT NULL DEFAULT '0.00',
  `subtotal` decimal(15,2) NOT NULL,
  `created_at` datetime DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL,
  `branch_id` int(11) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_branch_order` (`branch_id`,`order_id`),
  KEY `idx_sku_order_branch` (`sku`,`order_id`,`branch_id`)
) ENGINE=InnoDB AUTO_INCREMENT=2899 DEFAULT CHARSET=utf8mb4;

DROP TABLE IF EXISTS `keuangan`;
CREATE TABLE `keuangan` (
  `id` int(11) unsigned NOT NULL AUTO_INCREMENT,
  `branch_id` int(11) unsigned NOT NULL,
  `tanggal` date NOT NULL,
  `jenis` enum('EDC','Transfer','Pengeluaran') NOT NULL,
  `sumber` varchar(200) NOT NULL,
  `nama_pengirim` varchar(100) DEFAULT NULL,
  `subtotal` decimal(15,2) NOT NULL,
  `keterangan` text,
  `foto_bukti` varchar(255) DEFAULT NULL,
  `woo_order_id` int(11) unsigned DEFAULT NULL,
  `created_by` int(11) unsigned DEFAULT NULL,
  `status` varchar(20) NOT NULL DEFAULT 'active',
  `is_checked` tinyint(1) NOT NULL DEFAULT '0',
  `checked_at` datetime DEFAULT NULL,
  `checked_by` int(11) unsigned DEFAULT NULL,
  `mutasi_bank_id` int(11) DEFAULT NULL,
  `created_at` datetime DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `branch_id_tanggal` (`branch_id`,`tanggal`),
  KEY `jenis` (`jenis`),
  KEY `created_by` (`created_by`),
  KEY `fk_keuangan_mutasi_bank` (`mutasi_bank_id`),
  CONSTRAINT `fk_keuangan_mutasi_bank` FOREIGN KEY (`mutasi_bank_id`) REFERENCES `mutasi_bank` (`id`) ON DELETE SET NULL,
  CONSTRAINT `keuangan_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `keuangan_created_by_foreign` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=8158 DEFAULT CHARSET=utf8mb4;

DROP TABLE IF EXISTS `laporan_keuangan`;
CREATE TABLE `laporan_keuangan` (
  `id` int(11) unsigned NOT NULL AUTO_INCREMENT,
  `branch_id` int(11) unsigned NOT NULL,
  `tanggal` date NOT NULL,
  `penjualan_web` decimal(15,2) NOT NULL DEFAULT '0.00',
  `marketplace` decimal(15,2) NOT NULL DEFAULT '0.00',
  `edc_transfer` decimal(15,2) NOT NULL DEFAULT '0.00',
  `diskon` decimal(15,2) NOT NULL DEFAULT '0.00',
  `retur_konsumen` decimal(15,2) DEFAULT '0.00',
  `uang_fisik` decimal(15,2) NOT NULL DEFAULT '0.00',
  `pengeluaran` decimal(15,2) NOT NULL DEFAULT '0.00',
  `setoran` decimal(15,2) NOT NULL DEFAULT '0.00',
  `bank_id` int(11) unsigned DEFAULT NULL,
  `link_bukti` text,
  `foto_bukti` varchar(255) DEFAULT NULL COMMENT 'Filename of uploaded bukti transfer photo',
  `status` enum('draft','submitted','approved','revision') NOT NULL DEFAULT 'draft',
  `keterangan_revisi` text,
  `created_by` int(11) unsigned DEFAULT NULL,
  `verified_by` int(11) unsigned DEFAULT NULL,
  `verified_at` datetime DEFAULT NULL,
  `created_at` datetime DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `branch_id_tanggal` (`branch_id`,`tanggal`),
  KEY `status` (`status`),
  KEY `created_by` (`created_by`),
  KEY `verified_by` (`verified_by`),
  KEY `idx_bank_id` (`bank_id`),
  CONSTRAINT `fk_laporan_bank` FOREIGN KEY (`bank_id`) REFERENCES `banks` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `laporan_keuangan_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `laporan_keuangan_created_by_foreign` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE SET NULL,
  CONSTRAINT `laporan_keuangan_verified_by_foreign` FOREIGN KEY (`verified_by`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=384 DEFAULT CHARSET=utf8mb4;

DROP TABLE IF EXISTS `mutasi_bank`;
CREATE TABLE `mutasi_bank` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `bank` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `tanggal` date NOT NULL,
  `keterangan` text COLLATE utf8mb4_unicode_ci,
  `cabang` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `nominal` decimal(15,2) NOT NULL,
  `jenis` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `saldo` decimal(15,2) DEFAULT NULL,
  `nama_pengirim` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `no_ref` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `is_matched` tinyint(1) DEFAULT '0',
  `matched_at` datetime DEFAULT NULL,
  `bukti_id` int(11) DEFAULT NULL,
  `created_at` datetime DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `deleted_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_bank` (`bank`),
  KEY `idx_tanggal` (`tanggal`),
  KEY `idx_is_matched` (`is_matched`),
  KEY `idx_bukti_id` (`bukti_id`)
) ENGINE=InnoDB AUTO_INCREMENT=1719 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TABLE IF EXISTS `pemasukan`;
CREATE TABLE `pemasukan` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `tanggal` date NOT NULL,
  `branch_id` int(11) NOT NULL DEFAULT '1',
  `keterangan` varchar(255) NOT NULL,
  `jumlah` decimal(15,2) NOT NULL DEFAULT '0.00',
  `kategori` varchar(100) DEFAULT NULL,
  `created_by` int(11) DEFAULT NULL,
  `created_at` datetime DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_tanggal` (`tanggal`),
  KEY `idx_branch` (`branch_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

DROP TABLE IF EXISTS `pembelian`;
CREATE TABLE `pembelian` (
  `id` int(11) unsigned NOT NULL AUTO_INCREMENT,
  `branch_id` int(11) DEFAULT NULL,
  `no_faktur` varchar(50) NOT NULL,
  `tanggal` date NOT NULL,
  `total` bigint(20) NOT NULL DEFAULT '0',
  `status_verifikasi` enum('pending','disetujui','ditolak') NOT NULL DEFAULT 'pending',
  `catatan` text,
  `metode_pembayaran` int(11) DEFAULT NULL,
  `created_by` int(11) DEFAULT NULL,
  `created_at` datetime DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL,
  `verified_by` varchar(100) DEFAULT NULL,
  `verified_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `no_faktur` (`no_faktur`),
  KEY `branch_id` (`branch_id`),
  KEY `tanggal` (`tanggal`),
  KEY `status_verifikasi` (`status_verifikasi`)
) ENGINE=InnoDB AUTO_INCREMENT=1702 DEFAULT CHARSET=utf8mb4;

DROP TABLE IF EXISTS `pembelian_detail`;
CREATE TABLE `pembelian_detail` (
  `id` int(11) unsigned NOT NULL AUTO_INCREMENT,
  `pembelian_id` int(11) unsigned NOT NULL,
  `barang_id` int(11) unsigned NOT NULL,
  `supplier_id` int(11) DEFAULT NULL,
  `sku` varchar(50) DEFAULT NULL,
  `sku_supplier` varchar(50) DEFAULT NULL,
  `nama_barang` varchar(255) DEFAULT NULL,
  `harga_beli` bigint(20) NOT NULL DEFAULT '0',
  `harga_jual` bigint(20) DEFAULT '0',
  `qty` int(11) NOT NULL DEFAULT '0',
  `subtotal` bigint(20) NOT NULL DEFAULT '0',
  `jenis_pembelian` enum('restok','barang_baru','barang_master_auto') NOT NULL DEFAULT 'restok',
  `msku` varchar(50) DEFAULT NULL,
  `created_at` datetime DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL,
  `woocommerce_product_id` int(11) DEFAULT NULL COMMENT 'ID produk di WooCommerce',
  `woocommerce_variation_id` int(11) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `pembelian_id_barang_id` (`pembelian_id`,`barang_id`),
  KEY `jenis_pembelian` (`jenis_pembelian`),
  KEY `idx_woocommerce_product_id` (`woocommerce_product_id`)
) ENGINE=InnoDB AUTO_INCREMENT=12959 DEFAULT CHARSET=utf8mb4;

DROP TABLE IF EXISTS `pengeluaran_jenis`;
CREATE TABLE `pengeluaran_jenis` (
  `id` int(11) unsigned NOT NULL AUTO_INCREMENT,
  `nama_jenis` varchar(100) NOT NULL,
  `deskripsi` text,
  `status` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` datetime DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `status` (`status`)
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4;

DROP TABLE IF EXISTS `permissions`;
CREATE TABLE `permissions` (
  `id` int(20) unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL COMMENT 'Nama permission',
  `display_name` varchar(100) NOT NULL COMMENT 'Display name',
  `description` text,
  `category` varchar(50) DEFAULT NULL COMMENT 'Kategori',
  `created_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `name` (`name`)
) ENGINE=InnoDB AUTO_INCREMENT=154 DEFAULT CHARSET=utf8mb4;

DROP TABLE IF EXISTS `retur_supplier`;
CREATE TABLE `retur_supplier` (
  `id` int(11) unsigned NOT NULL AUTO_INCREMENT,
  `barang_id` int(11) unsigned NOT NULL,
  `jumlah` int(11) NOT NULL,
  `alasan` text NOT NULL,
  `tanggal` date NOT NULL,
  `user_id` int(11) unsigned NOT NULL,
  `branch_id` int(11) unsigned NOT NULL,
  `status` enum('pending','approved','rejected','canceled') NOT NULL DEFAULT 'pending',
  `approved_by` int(11) DEFAULT NULL,
  `approved_at` datetime DEFAULT NULL,
  `kembali_barang` enum('ya','tidak') DEFAULT NULL COMMENT 'Apakah barang fisik dikembalikan ke supplier',
  `qty_kembali` int(11) DEFAULT '0' COMMENT 'Qty yang benar-benar dikembalikan (bisa berbeda dari jumlah retur)',
  `reject_reason` text,
  `canceled_by` int(11) DEFAULT NULL,
  `canceled_at` datetime DEFAULT NULL,
  `cancel_reason` text,
  `created_at` datetime DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `fk_retur_supplier_barang` (`barang_id`),
  KEY `fk_retur_supplier_user` (`user_id`),
  KEY `fk_retur_supplier_branch` (`branch_id`),
  CONSTRAINT `fk_retur_supplier_barang` FOREIGN KEY (`barang_id`) REFERENCES `barang` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_retur_supplier_branch` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_retur_supplier_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=363 DEFAULT CHARSET=utf8mb4;

DROP TABLE IF EXISTS `return_details`;
CREATE TABLE `return_details` (
  `id` int(11) unsigned NOT NULL AUTO_INCREMENT,
  `return_id` int(11) unsigned NOT NULL,
  `barang_id` int(11) unsigned NOT NULL,
  `qty_return` int(11) unsigned NOT NULL,
  `harga_satuan` decimal(15,2) NOT NULL DEFAULT '0.00',
  `subtotal` decimal(15,2) NOT NULL DEFAULT '0.00',
  `keterangan` text,
  `is_exchange` tinyint(1) NOT NULL DEFAULT '0',
  `exchange_barang_id` int(11) unsigned DEFAULT NULL,
  `exchange_qty` int(11) unsigned NOT NULL DEFAULT '0',
  `created_at` datetime NOT NULL,
  PRIMARY KEY (`id`),
  KEY `return_details_exchange_barang_id_foreign` (`exchange_barang_id`),
  KEY `return_id` (`return_id`),
  KEY `barang_id` (`barang_id`),
  CONSTRAINT `return_details_barang_id_foreign` FOREIGN KEY (`barang_id`) REFERENCES `barang` (`id`),
  CONSTRAINT `return_details_exchange_barang_id_foreign` FOREIGN KEY (`exchange_barang_id`) REFERENCES `barang` (`id`) ON DELETE SET NULL ON UPDATE SET NULL,
  CONSTRAINT `return_details_return_id_foreign` FOREIGN KEY (`return_id`) REFERENCES `returns` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=223 DEFAULT CHARSET=utf8mb4;

DROP TABLE IF EXISTS `returns`;
CREATE TABLE `returns` (
  `id` int(11) unsigned NOT NULL AUTO_INCREMENT,
  `branch_id` int(11) unsigned NOT NULL,
  `no_retur` varchar(50) NOT NULL,
  `tanggal` date NOT NULL,
  `customer_name` varchar(255) NOT NULL,
  `customer_phone` varchar(20) DEFAULT NULL,
  `alasan_retur` enum('rusak','salah_ukuran','salah_warna','tidak_suka','lainnya') NOT NULL,
  `alasan_lainnya` text,
  `status_verifikasi` enum('pending','disetujui','ditolak','dibatalkan') NOT NULL DEFAULT 'pending',
  `status_barang` enum('pending','dijual_kembali','rusak','ditukar') NOT NULL DEFAULT 'pending',
  `catatan` text,
  `verified_by` varchar(255) DEFAULT NULL,
  `verified_at` datetime DEFAULT NULL,
  `created_by` int(11) unsigned DEFAULT NULL,
  `created_at` datetime NOT NULL,
  `updated_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `branch_id` (`branch_id`),
  KEY `status_verifikasi` (`status_verifikasi`)
) ENGINE=InnoDB AUTO_INCREMENT=191 DEFAULT CHARSET=utf8mb4;

DROP TABLE IF EXISTS `riwayat_penjualan`;
CREATE TABLE `riwayat_penjualan` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `tanggal` date NOT NULL,
  `sumber` varchar(50) NOT NULL DEFAULT 'Manual',
  `order_id` varchar(50) DEFAULT NULL,
  `total` decimal(15,2) NOT NULL,
  `verifikasi` tinyint(4) NOT NULL DEFAULT '0',
  `verified_by` varchar(50) DEFAULT NULL,
  `verified_at` datetime DEFAULT NULL,
  `created_at` datetime DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL,
  `branch_id` int(11) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_order_source_branch` (`order_id`,`sumber`,`branch_id`),
  KEY `idx_branch_tanggal_verifikasi` (`branch_id`,`tanggal`,`verifikasi`),
  KEY `idx_order_source_branch` (`order_id`,`sumber`,`branch_id`),
  KEY `idx_created_at` (`created_at`),
  KEY `idx_pagination_order` (`branch_id`,`tanggal`,`id`)
) ENGINE=InnoDB AUTO_INCREMENT=16012 DEFAULT CHARSET=utf8mb4;

DROP TABLE IF EXISTS `role_permissions`;
CREATE TABLE `role_permissions` (
  `id` int(20) unsigned NOT NULL AUTO_INCREMENT,
  `role_id` int(20) unsigned NOT NULL,
  `permission_id` int(20) unsigned NOT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `role_permission_unique` (`role_id`,`permission_id`),
  KEY `role_permissions_permission_fk` (`permission_id`),
  CONSTRAINT `role_permissions_permission_fk` FOREIGN KEY (`permission_id`) REFERENCES `permissions` (`id`) ON DELETE CASCADE,
  CONSTRAINT `role_permissions_role_fk` FOREIGN KEY (`role_id`) REFERENCES `roles` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=4491 DEFAULT CHARSET=utf8mb4;

DROP TABLE IF EXISTS `roles`;
CREATE TABLE `roles` (
  `id` int(20) unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(50) NOT NULL,
  `description` text,
  PRIMARY KEY (`id`),
  UNIQUE KEY `name` (`name`)
) ENGINE=InnoDB AUTO_INCREMENT=9 DEFAULT CHARSET=utf8mb4;

DROP TABLE IF EXISTS `stok_opname`;
CREATE TABLE `stok_opname` (
  `id` int(11) unsigned NOT NULL AUTO_INCREMENT,
  `branch_id` int(11) unsigned NOT NULL,
  `nama_opname` varchar(255) NOT NULL,
  `tanggal` date NOT NULL,
  `status` enum('draft','collecting','pending_approval','approved','rejected') NOT NULL DEFAULT 'draft',
  `created_by` int(11) unsigned NOT NULL,
  `verified_by` int(11) unsigned DEFAULT NULL,
  `verified_at` datetime DEFAULT NULL,
  `notes` text,
  `created_at` datetime DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `fk_stok_opname_branch` (`branch_id`),
  KEY `fk_stok_opname_created_by` (`created_by`),
  KEY `fk_stok_opname_verified_by` (`verified_by`),
  CONSTRAINT `fk_stok_opname_branch` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_stok_opname_created_by` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_stok_opname_verified_by` FOREIGN KEY (`verified_by`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=55 DEFAULT CHARSET=utf8mb4;

DROP TABLE IF EXISTS `stok_opname_detail`;
CREATE TABLE `stok_opname_detail` (
  `id` int(11) unsigned NOT NULL AUTO_INCREMENT,
  `stok_opname_id` int(11) unsigned NOT NULL,
  `barang_id` int(11) unsigned NOT NULL,
  `stok_sistem` int(11) NOT NULL DEFAULT '0',
  `stok_fisik` int(11) NOT NULL DEFAULT '0',
  `selisih` int(11) NOT NULL DEFAULT '0',
  `stok_sistem_akhir` int(11) DEFAULT NULL,
  `stok_fisik_akhir` int(11) DEFAULT NULL,
  `selisih_akhir` int(11) DEFAULT NULL,
  `adjusted_at` datetime DEFAULT NULL,
  `adjusted_by` int(10) unsigned DEFAULT NULL,
  `harga_beli` decimal(15,2) NOT NULL DEFAULT '0.00',
  `harga_jual` decimal(15,2) NOT NULL DEFAULT '0.00',
  `scanned_by` int(11) DEFAULT NULL,
  `scanned_at` datetime DEFAULT NULL,
  `keterangan` text,
  `created_at` datetime DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `fk_detail_opname` (`stok_opname_id`),
  KEY `fk_detail_barang` (`barang_id`),
  KEY `idx_adjusted_at` (`adjusted_at`),
  KEY `idx_adjusted_by` (`adjusted_by`),
  KEY `idx_stok_opname_id` (`stok_opname_id`),
  KEY `idx_scanned_at` (`scanned_at`),
  CONSTRAINT `fk_detail_barang` FOREIGN KEY (`barang_id`) REFERENCES `barang` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_detail_opname` FOREIGN KEY (`stok_opname_id`) REFERENCES `stok_opname` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `stok_opname_detail_adjusted_by_foreign` FOREIGN KEY (`adjusted_by`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=74117 DEFAULT CHARSET=utf8mb4;

DROP TABLE IF EXISTS `stok_opname_temp_scans`;
CREATE TABLE `stok_opname_temp_scans` (
  `id` int(11) unsigned NOT NULL AUTO_INCREMENT,
  `stok_opname_id` int(11) unsigned NOT NULL,
  `user_id` int(11) unsigned NOT NULL,
  `barang_id` int(11) unsigned NOT NULL,
  `stok_fisik` int(11) NOT NULL DEFAULT '1',
  `scan_timestamp` datetime NOT NULL,
  `created_at` datetime DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `fk_temp_scans_opname` (`stok_opname_id`),
  KEY `fk_temp_scans_user` (`user_id`),
  KEY `fk_temp_scans_barang` (`barang_id`),
  CONSTRAINT `fk_temp_scans_barang` FOREIGN KEY (`barang_id`) REFERENCES `barang` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_temp_scans_opname` FOREIGN KEY (`stok_opname_id`) REFERENCES `stok_opname` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_temp_scans_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

DROP TABLE IF EXISTS `stok_opname_user_input`;
CREATE TABLE `stok_opname_user_input` (
  `id` int(11) unsigned NOT NULL AUTO_INCREMENT,
  `stok_opname_id` int(11) unsigned NOT NULL,
  `user_id` int(11) unsigned NOT NULL,
  `barang_id` int(11) unsigned NOT NULL,
  `stok_fisik` int(11) NOT NULL DEFAULT '0',
  `keterangan` text,
  `status` enum('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  `reviewed_by` int(11) unsigned DEFAULT NULL,
  `reviewed_at` datetime DEFAULT NULL,
  `created_at` datetime DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `fk_user_input_opname` (`stok_opname_id`),
  KEY `fk_user_input_user` (`user_id`),
  KEY `fk_user_input_barang` (`barang_id`),
  KEY `fk_user_input_reviewer` (`reviewed_by`),
  CONSTRAINT `fk_user_input_barang` FOREIGN KEY (`barang_id`) REFERENCES `barang` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_user_input_opname` FOREIGN KEY (`stok_opname_id`) REFERENCES `stok_opname` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_user_input_reviewer` FOREIGN KEY (`reviewed_by`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_user_input_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=518798 DEFAULT CHARSET=utf8mb4;

DROP TABLE IF EXISTS `supplier`;
CREATE TABLE `supplier` (
  `id` int(11) unsigned NOT NULL AUTO_INCREMENT,
  `nama` varchar(100) NOT NULL,
  `alamat` text,
  `telepon` varchar(20) DEFAULT NULL,
  `email` varchar(100) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=854 DEFAULT CHARSET=utf8mb4;

DROP TABLE IF EXISTS `transfer`;
CREATE TABLE `transfer` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `branch_asal` int(10) unsigned NOT NULL,
  `branch_tujuan` int(10) unsigned NOT NULL,
  `user_id` int(10) unsigned NOT NULL,
  `created_at` datetime DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `transfer_branch_asal_foreign` (`branch_asal`),
  KEY `transfer_branch_tujuan_foreign` (`branch_tujuan`),
  KEY `transfer_user_id_foreign` (`user_id`),
  CONSTRAINT `transfer_branch_asal_foreign` FOREIGN KEY (`branch_asal`) REFERENCES `branches` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `transfer_branch_tujuan_foreign` FOREIGN KEY (`branch_tujuan`) REFERENCES `branches` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `transfer_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=41 DEFAULT CHARSET=utf8mb4;

DROP TABLE IF EXISTS `transfer_detail`;
CREATE TABLE `transfer_detail` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `transfer_id` int(10) unsigned NOT NULL,
  `barang_id` int(10) unsigned NOT NULL,
  `jumlah` int(11) NOT NULL DEFAULT '0',
  `created_at` datetime DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `transfer_detail_transfer_id_foreign` (`transfer_id`),
  KEY `transfer_detail_barang_id_foreign` (`barang_id`),
  CONSTRAINT `transfer_detail_barang_id_foreign` FOREIGN KEY (`barang_id`) REFERENCES `barang` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `transfer_detail_transfer_id_foreign` FOREIGN KEY (`transfer_id`) REFERENCES `transfer` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=88 DEFAULT CHARSET=utf8mb4;

DROP TABLE IF EXISTS `ukuran`;
CREATE TABLE `ukuran` (
  `id` int(11) unsigned NOT NULL AUTO_INCREMENT,
  `jenis_id` int(11) unsigned NOT NULL,
  `nama` varchar(50) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `ukuran_jenis_id_foreign` (`jenis_id`),
  CONSTRAINT `ukuran_jenis_id_foreign` FOREIGN KEY (`jenis_id`) REFERENCES `jenis` (`id`) ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=16 DEFAULT CHARSET=utf8mb4;

DROP TABLE IF EXISTS `users`;
CREATE TABLE `users` (
  `id` int(11) unsigned NOT NULL AUTO_INCREMENT,
  `username` varchar(100) NOT NULL,
  `password_hash` varchar(255) NOT NULL,
  `role_id` int(20) unsigned NOT NULL,
  `branch_id` int(20) unsigned DEFAULT NULL,
  `plant_id` int(20) unsigned DEFAULT NULL,
  `active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `username` (`username`),
  KEY `users_role_id_foreign` (`role_id`),
  KEY `users_branch_id_foreign` (`branch_id`),
  KEY `users_plant_id_foreign` (`plant_id`)
) ENGINE=InnoDB AUTO_INCREMENT=15 DEFAULT CHARSET=utf8mb4;

DROP TABLE IF EXISTS `warna`;
CREATE TABLE `warna` (
  `id` int(11) unsigned NOT NULL AUTO_INCREMENT,
  `nama` varchar(50) NOT NULL,
  `kode_hex` varchar(7) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=145 DEFAULT CHARSET=utf8mb4;

DROP TABLE IF EXISTS `whatsapp_config`;
CREATE TABLE `whatsapp_config` (
  `id` int(11) unsigned NOT NULL AUTO_INCREMENT,
  `api_host` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'URL API Wablas (e.g., https://pati.wablas.com)',
  `api_token` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'Token API dari Wablas',
  `is_active` tinyint(1) NOT NULL DEFAULT '1' COMMENT '1=Aktif, 0=Nonaktif',
  `created_at` datetime DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TABLE IF EXISTS `whatsapp_logs`;
CREATE TABLE `whatsapp_logs` (
  `id` int(11) unsigned NOT NULL AUTO_INCREMENT,
  `notification_type` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'Tipe notifikasi',
  `phone_number` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'Nomor telepon tujuan',
  `message` text COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'Isi pesan yang dikirim',
  `response` text COLLATE utf8mb4_unicode_ci COMMENT 'Response dari API Wablas (JSON)',
  `status` enum('success','failed') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'failed' COMMENT 'Status pengiriman',
  `error_message` text COLLATE utf8mb4_unicode_ci COMMENT 'Pesan error jika gagal',
  `created_at` datetime DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_notification_type` (`notification_type`),
  KEY `idx_status` (`status`),
  KEY `idx_created_at` (`created_at`)
) ENGINE=InnoDB AUTO_INCREMENT=1699 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TABLE IF EXISTS `whatsapp_recipients`;
CREATE TABLE `whatsapp_recipients` (
  `id` int(11) unsigned NOT NULL AUTO_INCREMENT,
  `notification_type` enum('pembelian','pengiriman_produksi','retur_supplier','retur_konsumen','keuangan') COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'Tipe notifikasi',
  `phone_number` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'Nomor telepon penerima (format: 628xxx)',
  `name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'Nama penerima',
  `is_active` tinyint(1) NOT NULL DEFAULT '1' COMMENT '1=Aktif, 0=Nonaktif',
  `created_at` datetime DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_notification_type` (`notification_type`),
  KEY `idx_is_active` (`is_active`)
) ENGINE=InnoDB AUTO_INCREMENT=15 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;
