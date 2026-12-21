-- Warungin Comparative DSS (spk_warungin)
-- MySQL 8.0+ InnoDB Schema (utf8mb4_unicode_ci)

CREATE DATABASE IF NOT EXISTS spk_warungin
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;

USE spk_warungin;

-- Drop tables in reverse foreign-key order for clean re-application
DROP TABLE IF EXISTS sensitivity_weights;
DROP TABLE IF EXISTS sensitivity_scenarios;
DROP TABLE IF EXISTS ahp_audits;
DROP TABLE IF EXISTS ahp_pairwise;
DROP TABLE IF EXISTS alternative_scores;
DROP TABLE IF EXISTS alternatives;
DROP TABLE IF EXISTS criteria;
DROP TABLE IF EXISTS project_config;

CREATE TABLE project_config (
    config_key VARCHAR(64) PRIMARY KEY,
    config_value TEXT NOT NULL,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE criteria (
    id INT AUTO_INCREMENT PRIMARY KEY,
    code VARCHAR(16) NOT NULL UNIQUE,
    name VARCHAR(120) NOT NULL,
    type ENUM('benefit', 'cost') NOT NULL,
    unit VARCHAR(64) NOT NULL,
    manual_weight DOUBLE NOT NULL,
    ahp_weight DOUBLE NOT NULL DEFAULT 0,
    sort_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT chk_crit_manual_weight CHECK (manual_weight >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE alternatives (
    id INT AUTO_INCREMENT PRIMARY KEY,
    code VARCHAR(16) NOT NULL UNIQUE,
    name VARCHAR(160) NOT NULL,
    source_type ENUM('wajib_brief', 'tambahan') NOT NULL DEFAULT 'tambahan',
    rationale TEXT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE alternative_scores (
    id INT AUTO_INCREMENT PRIMARY KEY,
    alternative_id INT NOT NULL,
    criterion_id INT NOT NULL,
    raw_value DOUBLE NOT NULL,
    CONSTRAINT chk_raw_value_positive CHECK (raw_value > 0),
    UNIQUE KEY uq_alt_crit (alternative_id, criterion_id),
    CONSTRAINT fk_scores_alt FOREIGN KEY (alternative_id) REFERENCES alternatives(id) ON DELETE CASCADE,
    CONSTRAINT fk_scores_crit FOREIGN KEY (criterion_id) REFERENCES criteria(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE ahp_pairwise (
    id INT AUTO_INCREMENT PRIMARY KEY,
    criterion_row_id INT NOT NULL,
    criterion_col_id INT NOT NULL,
    numerator INT NOT NULL,
    denominator INT NOT NULL,
    numeric_value DOUBLE NOT NULL,
    CONSTRAINT chk_ahp_num CHECK (numerator >= 1),
    CONSTRAINT chk_ahp_den CHECK (denominator >= 1),
    CONSTRAINT chk_ahp_val CHECK (numeric_value > 0),
    UNIQUE KEY uq_ahp_pair (criterion_row_id, criterion_col_id),
    CONSTRAINT fk_ahp_row FOREIGN KEY (criterion_row_id) REFERENCES criteria(id) ON DELETE CASCADE,
    CONSTRAINT fk_ahp_col FOREIGN KEY (criterion_col_id) REFERENCES criteria(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE ahp_audits (
    id INT AUTO_INCREMENT PRIMARY KEY,
    lambda_max DOUBLE NOT NULL,
    ci DOUBLE NOT NULL,
    ri DOUBLE NOT NULL,
    cr DOUBLE NOT NULL,
    is_consistent TINYINT(1) NOT NULL,
    converged_iter INT NOT NULL,
    matrix_order INT NOT NULL,
    iterations_json JSON NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE sensitivity_scenarios (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(120) NOT NULL UNIQUE,
    description VARCHAR(255) NOT NULL DEFAULT '',
    is_preset TINYINT(1) NOT NULL DEFAULT 1,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE sensitivity_weights (
    id INT AUTO_INCREMENT PRIMARY KEY,
    scenario_id INT NOT NULL,
    criterion_id INT NOT NULL,
    weight DOUBLE NOT NULL,
    CONSTRAINT chk_sw_weight CHECK (weight >= 0),
    UNIQUE KEY uq_scen_crit (scenario_id, criterion_id),
    CONSTRAINT fk_sw_scen FOREIGN KEY (scenario_id) REFERENCES sensitivity_scenarios(id) ON DELETE CASCADE,
    CONSTRAINT fk_sw_crit FOREIGN KEY (criterion_id) REFERENCES criteria(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
