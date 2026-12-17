-- ============================================================
-- L'OrdalTre.in — Multi-Tenant Event & Ticketing SaaS Platform
-- Complete Database Schema Migration (14 Production Tables)
-- Database: ordal_ticketing
-- ============================================================

CREATE DATABASE IF NOT EXISTS `ordal_ticketing`
  DEFAULT CHARACTER SET utf8mb4
  DEFAULT COLLATE utf8mb4_unicode_ci;

USE `ordal_ticketing`;

-- ============================================================
-- 1. saas_admin
-- ============================================================
CREATE TABLE IF NOT EXISTS `saas_admin` (
  `admin_id`      VARCHAR(36)  NOT NULL,
  `username`      VARCHAR(50)  NOT NULL UNIQUE,
  `password_hash` VARCHAR(255) NOT NULL,
  `email`         VARCHAR(100) NOT NULL UNIQUE,
  `created_at`    TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`admin_id`)
) ENGINE=InnoDB;

-- ============================================================
-- 2. tenant
-- Note: domain_name is nullable until Super Admin provisions it
-- ============================================================
CREATE TABLE IF NOT EXISTS `tenant` (
  `tenant_id`            VARCHAR(36)  NOT NULL,
  `domain_name`          VARCHAR(100) DEFAULT NULL UNIQUE,
  `name`                 VARCHAR(150) NOT NULL,
  `email`                VARCHAR(150) NOT NULL UNIQUE,
  `brand_logo`           TEXT         DEFAULT NULL,
  `custom_domain`        VARCHAR(200) DEFAULT NULL,
  `ticketing_site_title` VARCHAR(200) DEFAULT NULL,
  `ticketing_site_tagline` TEXT       DEFAULT NULL,
  `package_id`           ENUM('PACKAGE_1','PACKAGE_2','PACKAGE_3') NOT NULL DEFAULT 'PACKAGE_1',
  `max_event_limit`      INT          NOT NULL DEFAULT 2,
  `event_used`           INT          NOT NULL DEFAULT 0 COMMENT 'Cumulative event slots ever consumed - NEVER decremented by delete/archive (business rule: quota is lifetime usage, not active count)',
  `refund_h_days`        INT          DEFAULT 3,
  `refund_percent`       DECIMAL(5,2) DEFAULT 10.00,
  `tenant_username`      VARCHAR(50)  DEFAULT NULL UNIQUE,
  `tenant_password_hash` VARCHAR(255) DEFAULT NULL,
  `contact_name`         VARCHAR(150) DEFAULT NULL COMMENT 'Nama lengkap pendaftar EO',
  `approved_at`          DATETIME     DEFAULT NULL,
  `rejected_at`          DATETIME     DEFAULT NULL,
  `reject_reason`        VARCHAR(500) DEFAULT NULL,
  `must_change_password` TINYINT(1)   NOT NULL DEFAULT 0,
  `last_login_at`        DATETIME     DEFAULT NULL,
  `email_delivery_status` VARCHAR(20) DEFAULT NULL COMMENT 'SENT/FAILED/SKIPPED',
  `email_delivery_error` VARCHAR(500) DEFAULT NULL,
  `blocked_by`           VARCHAR(36)  DEFAULT NULL COMMENT 'admin_id pemblokir',
  `blocked_at`           DATETIME     DEFAULT NULL,
  `block_reason`         VARCHAR(500) DEFAULT NULL,
  `block_note`           VARCHAR(1000) DEFAULT NULL,
  `created_at`           TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  `updated_at`           TIMESTAMP    DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`tenant_id`)
) ENGINE=InnoDB;

-- ============================================================
-- 3. tenant_subscription_invoice
-- ============================================================
CREATE TABLE IF NOT EXISTS `tenant_subscription_invoice` (
  `invoice_id`         VARCHAR(36)    NOT NULL,
  `tenant_id`          VARCHAR(36)    NOT NULL,
  `amount_paid`        DECIMAL(15,2)  NOT NULL DEFAULT 0,
  `rental_days_bought` INT            NOT NULL DEFAULT 30,
  `payment_status`     ENUM('PENDING','PAID','FAILED','REFUNDED') NOT NULL DEFAULT 'PENDING',
  `whatsapp_number`    VARCHAR(30)    NOT NULL,
  `created_at`         TIMESTAMP      DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`invoice_id`),
  KEY `idx_tsi_tenant` (`tenant_id`),
  CONSTRAINT `fk_tsi_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenant`(`tenant_id`) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ============================================================
-- 4. tenant_billing
-- ============================================================
CREATE TABLE IF NOT EXISTS `tenant_billing` (
  `billing_id`              VARCHAR(36)    NOT NULL,
  `tenant_id`               VARCHAR(36)    NOT NULL UNIQUE,
  `current_deposit_balance`  DECIMAL(15,2)  NOT NULL DEFAULT 0,
  `rental_start_date`        DATE           DEFAULT NULL,
  `rental_end_date`          DATE           DEFAULT NULL,
  `tenant_status`            ENUM('PENDING_PROVISION','ACTIVE','EXPIRED','BLOCKED_DEPOSIT','REJECTED','BLOCKED') NOT NULL DEFAULT 'PENDING_PROVISION',
  `auto_block_status`        TINYINT(1)     NOT NULL DEFAULT 0,
  `last_topup_date`          TIMESTAMP      NULL DEFAULT NULL,
  `created_at`               TIMESTAMP      DEFAULT CURRENT_TIMESTAMP,
  `updated_at`               TIMESTAMP      DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`billing_id`),
  KEY `idx_tb_tenant` (`tenant_id`),
  CONSTRAINT `fk_tb_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenant`(`tenant_id`) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ============================================================
-- 5. tenant_payment_config
-- ============================================================
CREATE TABLE IF NOT EXISTS `tenant_payment_config` (
  `config_id`   VARCHAR(36)  NOT NULL,
  `tenant_id`   VARCHAR(36)  NOT NULL,
  `pg_provider`  VARCHAR(50)  NOT NULL DEFAULT 'MIDTRANS',
  `server_key`  VARCHAR(255) DEFAULT NULL,
  `client_key`  VARCHAR(255) DEFAULT NULL,
  `is_active`   TINYINT(1)   NOT NULL DEFAULT 1,
  `created_at`  TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`config_id`),
  KEY `idx_tpc_tenant` (`tenant_id`),
  CONSTRAINT `fk_tpc_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenant`(`tenant_id`) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ============================================================
-- 6. event
-- ============================================================
CREATE TABLE IF NOT EXISTS `event` (
  `event_id`           VARCHAR(36)  NOT NULL,
  `tenant_id`          VARCHAR(36)  NOT NULL,
  `event_name`         VARCHAR(200) NOT NULL,
  `category`           VARCHAR(50)  DEFAULT 'Umum',
  `description`        TEXT         DEFAULT NULL,
  `event_images`       TEXT         DEFAULT NULL,
  `event_date`         DATETIME     DEFAULT NULL,
  `venue_name`         VARCHAR(200) DEFAULT NULL,
  `venue_coordinates`  VARCHAR(100) DEFAULT NULL,
  `maps_url`           TEXT         DEFAULT NULL,
  `whatsapp_group_url` VARCHAR(255) DEFAULT NULL,
  `gojek_url`          VARCHAR(255) DEFAULT NULL,
  `grab_url`           VARCHAR(255) DEFAULT NULL,
  `theme_color`        VARCHAR(50)  DEFAULT '#6B0B0C',
  `event_logo`         LONGTEXT     DEFAULT NULL,
  `social_media`       JSON         DEFAULT NULL,
  `is_active`          TINYINT(1)   NOT NULL DEFAULT 1,
  `created_at`         TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  `updated_at`         TIMESTAMP    DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`event_id`),
  KEY `idx_event_tenant` (`tenant_id`),
  CONSTRAINT `fk_event_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenant`(`tenant_id`) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ============================================================
-- 7. ticket_tier
-- ============================================================
CREATE TABLE IF NOT EXISTS `ticket_tier` (
  `tier_id`            VARCHAR(36)   NOT NULL,
  `event_id`           VARCHAR(36)   NOT NULL,
  `tier_name`          VARCHAR(100)  NOT NULL,
  `price`              DECIMAL(15,2) NOT NULL DEFAULT 0,
  `total_quota`        INT           NOT NULL DEFAULT 0,
  `available_quota`    INT           NOT NULL DEFAULT 0,
  `max_purchase_limit` INT           NOT NULL DEFAULT 5,
  `start_sales_date`   DATETIME      DEFAULT NULL,
  `end_sales_date`     DATETIME      DEFAULT NULL,
  `created_at`         TIMESTAMP     DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`tier_id`),
  KEY `idx_tt_event` (`event_id`),
  CONSTRAINT `fk_tt_event` FOREIGN KEY (`event_id`) REFERENCES `event`(`event_id`) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ============================================================
-- 8. user_account
-- ============================================================
CREATE TABLE IF NOT EXISTS `user_account` (
  `user_id`      VARCHAR(36)  NOT NULL,
  `google_fb_id` VARCHAR(200) DEFAULT NULL,
  `name`         VARCHAR(150) NOT NULL,
  `email`        VARCHAR(150) NOT NULL,
  `phone_number` VARCHAR(30)  DEFAULT NULL,
  `nik`          VARCHAR(20)  DEFAULT NULL,
  `created_at`   TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`user_id`),
  UNIQUE KEY `uq_ua_email` (`email`)
) ENGINE=InnoDB;

-- ============================================================
-- 9. orders
-- ============================================================
CREATE TABLE IF NOT EXISTS `orders` (
  `order_id`            VARCHAR(36)    NOT NULL,
  `tenant_id`           VARCHAR(36)    NOT NULL,
  `event_id`            VARCHAR(36)    NOT NULL,
  `user_id`             VARCHAR(36)    NOT NULL,
  `total_amount`        DECIMAL(15,2)  NOT NULL DEFAULT 0,
  `order_status`        ENUM('PENDING','PAID','EXPIRED','CANCELLED','REFUNDED') NOT NULL DEFAULT 'PENDING',
  `payment_method`      VARCHAR(50)    DEFAULT NULL,
  `payment_gateway_ref` VARCHAR(200)   DEFAULT NULL,
  `created_at`          TIMESTAMP      DEFAULT CURRENT_TIMESTAMP,
  `updated_at`          TIMESTAMP      DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`order_id`),
  KEY `idx_ord_tenant` (`tenant_id`),
  KEY `idx_ord_event` (`event_id`),
  KEY `idx_ord_user` (`user_id`),
  CONSTRAINT `fk_ord_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenant`(`tenant_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_ord_event`  FOREIGN KEY (`event_id`)  REFERENCES `event`(`event_id`)  ON DELETE CASCADE,
  CONSTRAINT `fk_ord_user`   FOREIGN KEY (`user_id`)   REFERENCES `user_account`(`user_id`) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ============================================================
-- 10. order_item
-- ============================================================
CREATE TABLE IF NOT EXISTS `order_item` (
  `item_id`    VARCHAR(36)    NOT NULL,
  `order_id`   VARCHAR(36)    NOT NULL,
  `tier_id`    VARCHAR(36)    NOT NULL,
  `quantity`   INT            NOT NULL DEFAULT 1,
  `unit_price` DECIMAL(15,2)  NOT NULL DEFAULT 0,
  `subtotal`   DECIMAL(15,2)  NOT NULL DEFAULT 0,
  PRIMARY KEY (`item_id`),
  KEY `idx_oi_order` (`order_id`),
  KEY `idx_oi_tier` (`tier_id`),
  CONSTRAINT `fk_oi_order` FOREIGN KEY (`order_id`) REFERENCES `orders`(`order_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_oi_tier`  FOREIGN KEY (`tier_id`)  REFERENCES `ticket_tier`(`tier_id`) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ============================================================
-- 11. ticket
-- ============================================================
CREATE TABLE IF NOT EXISTS `ticket` (
  `ticket_id`     VARCHAR(36)  NOT NULL,
  `order_id`      VARCHAR(36)  NOT NULL,
  `tier_id`       VARCHAR(36)  NOT NULL,
  `event_id`      VARCHAR(36)  NOT NULL,
  `tenant_id`     VARCHAR(36)  NOT NULL,
  `user_id`       VARCHAR(36)  NOT NULL,
  `wa_link_group` VARCHAR(500) DEFAULT NULL,
  `ticket_status` ENUM('VALID','USED','REFUNDED','CANCELLED') NOT NULL DEFAULT 'VALID',
  `qr_code_hash`  VARCHAR(128) NOT NULL UNIQUE,
  `created_at`    TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`ticket_id`),
  KEY `idx_tkt_order`  (`order_id`),
  KEY `idx_tkt_event`  (`event_id`),
  KEY `idx_tkt_tenant` (`tenant_id`),
  KEY `idx_tkt_user`   (`user_id`),
  CONSTRAINT `fk_tkt_order`  FOREIGN KEY (`order_id`)  REFERENCES `orders`(`order_id`)      ON DELETE CASCADE,
  CONSTRAINT `fk_tkt_tier`   FOREIGN KEY (`tier_id`)   REFERENCES `ticket_tier`(`tier_id`)   ON DELETE CASCADE,
  CONSTRAINT `fk_tkt_event`  FOREIGN KEY (`event_id`)  REFERENCES `event`(`event_id`)        ON DELETE CASCADE,
  CONSTRAINT `fk_tkt_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenant`(`tenant_id`)      ON DELETE CASCADE,
  CONSTRAINT `fk_tkt_user`   FOREIGN KEY (`user_id`)   REFERENCES `user_account`(`user_id`)  ON DELETE CASCADE
) ENGINE=InnoDB;

-- ============================================================
-- 12. deposit_log
-- ============================================================
CREATE TABLE IF NOT EXISTS `deposit_log` (
  `log_id`           VARCHAR(36)    NOT NULL,
  `tenant_id`        VARCHAR(36)    NOT NULL,
  `ticket_id`        VARCHAR(36)    DEFAULT NULL,
  `transaction_type` ENUM('TOPUP','PLATFORM_FEE_DEDUCTION','REFUND_CREDIT','ADJUSTMENT') NOT NULL,
  `amount`           DECIMAL(15,2)  NOT NULL DEFAULT 0,
  `log_date`         TIMESTAMP      DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`log_id`),
  KEY `idx_dl_tenant` (`tenant_id`),
  CONSTRAINT `fk_dl_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenant`(`tenant_id`) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ============================================================
-- 13. user_refund_request
-- ============================================================
CREATE TABLE IF NOT EXISTS `user_refund_request` (
  `refund_id`               VARCHAR(36)    NOT NULL,
  `ticket_id`               VARCHAR(36)    NOT NULL,
  `request_date`            TIMESTAMP      DEFAULT CURRENT_TIMESTAMP,
  `reason`                  TEXT           DEFAULT NULL,
  `status`                  ENUM('PENDING','APPROVED','REJECTED') NOT NULL DEFAULT 'PENDING',
  `refund_amount_calculated` DECIMAL(15,2) DEFAULT 0,
  `processed_at`            TIMESTAMP      NULL DEFAULT NULL,
  PRIMARY KEY (`refund_id`),
  KEY `idx_urr_ticket` (`ticket_id`),
  CONSTRAINT `fk_urr_ticket` FOREIGN KEY (`ticket_id`) REFERENCES `ticket`(`ticket_id`) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ============================================================
-- 14. staff_account
-- ============================================================
CREATE TABLE IF NOT EXISTS `staff_account` (
  `staff_id`       VARCHAR(36)  NOT NULL,
  `tenant_id`      VARCHAR(36)  NOT NULL,
  `name`           VARCHAR(150) NOT NULL,
  `role`           VARCHAR(50)  NOT NULL DEFAULT 'SCANNER',
  `app_access_key` VARCHAR(64)  NOT NULL UNIQUE,
  `created_at`     TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`staff_id`),
  KEY `idx_sa_tenant` (`tenant_id`),
  CONSTRAINT `fk_sa_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenant`(`tenant_id`) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ============================================================
-- 15. checkin_log
-- ============================================================
CREATE TABLE IF NOT EXISTS `checkin_log` (
  `checkin_id`      VARCHAR(36) NOT NULL,
  `ticket_id`       VARCHAR(36) NOT NULL,
  `staff_id`        VARCHAR(36) NOT NULL,
  `timestamp`       TIMESTAMP   DEFAULT CURRENT_TIMESTAMP,
  `online_offline`  ENUM('ONLINE','OFFLINE') NOT NULL DEFAULT 'ONLINE',
  `sync_status`     ENUM('SYNCED','LOCAL_ONLY') NOT NULL DEFAULT 'SYNCED',
  PRIMARY KEY (`checkin_id`),
  KEY `idx_cl_ticket` (`ticket_id`),
  KEY `idx_cl_staff` (`staff_id`),
  CONSTRAINT `fk_cl_ticket` FOREIGN KEY (`ticket_id`) REFERENCES `ticket`(`ticket_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_cl_staff`  FOREIGN KEY (`staff_id`)  REFERENCES `staff_account`(`staff_id`) ON DELETE CASCADE
) ENGINE=InnoDB;
