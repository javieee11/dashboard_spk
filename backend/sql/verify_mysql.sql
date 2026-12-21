-- Verification SQL for spk_warungin Data Freeze
USE spk_warungin;

DROP PROCEDURE IF EXISTS _verify_spk_warungin;

DELIMITER $$
CREATE PROCEDURE _verify_spk_warungin()
BEGIN
    DECLARE v_innodb_count INT DEFAULT 0;
    DECLARE v_cnt_config INT DEFAULT 0;
    DECLARE v_cnt_crit INT DEFAULT 0;
    DECLARE v_cnt_alt INT DEFAULT 0;
    DECLARE v_cnt_scores INT DEFAULT 0;
    DECLARE v_cnt_pairwise INT DEFAULT 0;
    DECLARE v_cnt_scenarios INT DEFAULT 0;
    DECLARE v_cnt_sw INT DEFAULT 0;
    DECLARE v_cnt_audits INT DEFAULT 0;
    DECLARE v_min_raw DOUBLE DEFAULT 0;
    DECLARE v_non_pos INT DEFAULT 0;
    DECLARE v_manual_sum DOUBLE DEFAULT 0;
    DECLARE v_ahp_sum DOUBLE DEFAULT 0;
    DECLARE v_bad_scen INT DEFAULT 0;
    DECLARE v_recip_err INT DEFAULT 0;
    DECLARE v_diag_err INT DEFAULT 0;
    DECLARE v_latest_cr DOUBLE DEFAULT -1;

    -- 1. All 8 InnoDB tables exist
    SELECT COUNT(*) INTO v_innodb_count
    FROM information_schema.tables
    WHERE table_schema = 'spk_warungin'
      AND engine = 'InnoDB'
      AND table_name IN (
          'project_config',
          'criteria',
          'alternatives',
          'alternative_scores',
          'ahp_pairwise',
          'ahp_audits',
          'sensitivity_scenarios',
          'sensitivity_weights'
      );

    IF v_innodb_count <> 8 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Verification failed: expected 8 InnoDB tables in spk_warungin';
    END IF;

    -- 2. Exact row counts
    SELECT COUNT(*) INTO v_cnt_config FROM project_config;
    SELECT COUNT(*) INTO v_cnt_crit FROM criteria;
    SELECT COUNT(*) INTO v_cnt_alt FROM alternatives;
    SELECT COUNT(*) INTO v_cnt_scores FROM alternative_scores;
    SELECT COUNT(*) INTO v_cnt_pairwise FROM ahp_pairwise;
    SELECT COUNT(*) INTO v_cnt_scenarios FROM sensitivity_scenarios;
    SELECT COUNT(*) INTO v_cnt_sw FROM sensitivity_weights;
    SELECT COUNT(*) INTO v_cnt_audits FROM ahp_audits;

    IF v_cnt_config <> 5 OR v_cnt_crit <> 6 OR v_cnt_alt <> 15 OR v_cnt_scores <> 90
       OR v_cnt_pairwise <> 36 OR v_cnt_scenarios <> 3 OR v_cnt_sw <> 18 OR v_cnt_audits < 1 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Verification failed: row counts do not match Data Freeze';
    END IF;

    -- 3. MIN(raw_value) == 1.0 and no non-positive scores
    SELECT MIN(raw_value), SUM(CASE WHEN raw_value <= 0 THEN 1 ELSE 0 END)
    INTO v_min_raw, v_non_pos
    FROM alternative_scores;

    IF ABS(v_min_raw - 1.0) > 1e-9 OR v_non_pos <> 0 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Verification failed: alternative_scores raw_value check failed';
    END IF;

    -- 4. Weight sums
    SELECT SUM(manual_weight), SUM(ahp_weight)
    INTO v_manual_sum, v_ahp_sum
    FROM criteria;

    IF ABS(v_manual_sum - 1.0) > 1e-6 OR ABS(v_ahp_sum - 1.0) > 1e-6 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Verification failed: criteria weight sum != 1.0';
    END IF;

    SELECT COUNT(*) INTO v_bad_scen
    FROM (
        SELECT scenario_id, SUM(weight) AS w_sum
        FROM sensitivity_weights
        GROUP BY scenario_id
        HAVING ABS(w_sum - 1.0) > 1e-6
    ) t;

    IF v_bad_scen <> 0 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Verification failed: sensitivity_weights scenario sum != 1.0';
    END IF;

    -- 5. AHP reciprocal & diagonal integrity
    SELECT COUNT(*) INTO v_recip_err
    FROM ahp_pairwise a
    JOIN ahp_pairwise b
      ON a.criterion_row_id = b.criterion_col_id
     AND a.criterion_col_id = b.criterion_row_id
    WHERE ABS(a.numeric_value * b.numeric_value - 1.0) > 1e-9;

    SELECT COUNT(*) INTO v_diag_err
    FROM ahp_pairwise
    WHERE criterion_row_id = criterion_col_id
      AND ABS(numeric_value - 1.0) > 1e-9;

    IF v_recip_err <> 0 OR v_diag_err <> 0 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Verification failed: AHP pairwise reciprocal/diagonal error';
    END IF;

    -- 6. Latest ahp_audits.cr == 0.0044529617 within 1e-9
    SELECT cr INTO v_latest_cr
    FROM ahp_audits
    ORDER BY id DESC
    LIMIT 1;

    IF ABS(v_latest_cr - 0.0044529617) > 1e-9 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Verification failed: ahp_audits.cr mismatch';
    END IF;

    SELECT
        v_innodb_count AS innodb_tables,
        v_cnt_config AS project_config_rows,
        v_cnt_crit AS criteria_rows,
        v_cnt_alt AS alternatives_rows,
        v_cnt_scores AS alternative_scores_rows,
        v_cnt_pairwise AS ahp_pairwise_rows,
        v_cnt_scenarios AS sensitivity_scenarios_rows,
        v_cnt_sw AS sensitivity_weights_rows,
        v_cnt_audits AS ahp_audits_rows,
        v_min_raw AS min_raw_value,
        v_manual_sum AS manual_weight_sum,
        v_ahp_sum AS ahp_weight_sum,
        v_recip_err AS ahp_reciprocal_errors,
        v_latest_cr AS latest_ahp_cr,
        'PASS' AS verification_status;
END$$
DELIMITER ;

CALL _verify_spk_warungin();
DROP PROCEDURE IF EXISTS _verify_spk_warungin;
