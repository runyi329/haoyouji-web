-- Limited mall multidimensional product classification. Prepare only; run
-- explicitly through an authorized deployment. DDL must run before any
-- transaction because MySQL DDL implicitly commits.
-- Product-level modes decide whether a dimension uses automatic tags or the
-- administrator's manual tags; tags are never exposed as a public taxonomy.

CREATE TABLE IF NOT EXISTS miban_product_classification_dimensions (
  dimension_key VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  label VARCHAR(32) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  updated_by VARCHAR(64) NOT NULL DEFAULT '',
  PRIMARY KEY (dimension_key)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS miban_product_classification_options (
  dimension_key VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  option_key VARCHAR(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  label VARCHAR(64) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  updated_by VARCHAR(64) NOT NULL DEFAULT '',
  PRIMARY KEY (dimension_key, option_key)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS miban_product_classification_modes (
  product_key VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  dimension_key VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  mode ENUM('auto','manual') NOT NULL DEFAULT 'auto',
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  updated_by VARCHAR(64) NOT NULL DEFAULT '',
  PRIMARY KEY (product_key, dimension_key)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS miban_product_classification_tags (
  product_key VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  dimension_key VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  option_key VARCHAR(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  updated_by VARCHAR(64) NOT NULL DEFAULT '',
  PRIMARY KEY (product_key, dimension_key, option_key)
) ENGINE=InnoDB;

INSERT IGNORE INTO miban_product_classification_dimensions (dimension_key, label, sort_order, is_active, updated_by) VALUES ('brand', '品牌', 0, 1, '');
INSERT IGNORE INTO miban_product_classification_options (dimension_key, option_key, label, sort_order, is_active, updated_by) VALUES ('brand', 'guizhou', '贵州精选', 0, 1, '');
INSERT IGNORE INTO miban_product_classification_options (dimension_key, option_key, label, sort_order, is_active, updated_by) VALUES ('brand', 'spain', '西班牙精选', 1, 1, '');
INSERT IGNORE INTO miban_product_classification_options (dimension_key, option_key, label, sort_order, is_active, updated_by) VALUES ('brand', 'france', '法国精选', 2, 1, '');
INSERT IGNORE INTO miban_product_classification_options (dimension_key, option_key, label, sort_order, is_active, updated_by) VALUES ('brand', 'germany', '德国精选', 3, 1, '');
INSERT IGNORE INTO miban_product_classification_options (dimension_key, option_key, label, sort_order, is_active, updated_by) VALUES ('brand', 'belgium', '比利时精选', 4, 1, '');
INSERT IGNORE INTO miban_product_classification_options (dimension_key, option_key, label, sort_order, is_active, updated_by) VALUES ('brand', 'netherlands', '荷兰精选', 5, 1, '');
INSERT IGNORE INTO miban_product_classification_options (dimension_key, option_key, label, sort_order, is_active, updated_by) VALUES ('brand', 'italy', '意大利精选', 6, 1, '');
INSERT IGNORE INTO miban_product_classification_options (dimension_key, option_key, label, sort_order, is_active, updated_by) VALUES ('brand', 'switzerland', '瑞士精选', 7, 1, '');
INSERT IGNORE INTO miban_product_classification_options (dimension_key, option_key, label, sort_order, is_active, updated_by) VALUES ('brand', 'norway', '挪威精选', 8, 1, '');
INSERT IGNORE INTO miban_product_classification_options (dimension_key, option_key, label, sort_order, is_active, updated_by) VALUES ('brand', 'herbalife', '康宝莱精选', 9, 1, '');
INSERT IGNORE INTO miban_product_classification_options (dimension_key, option_key, label, sort_order, is_active, updated_by) VALUES ('brand', 'tuoquetang', '佗鹊堂精选', 10, 1, '');
INSERT IGNORE INTO miban_product_classification_options (dimension_key, option_key, label, sort_order, is_active, updated_by) VALUES ('brand', 'lingchuang', '凌创生物精选', 11, 1, '');
INSERT IGNORE INTO miban_product_classification_options (dimension_key, option_key, label, sort_order, is_active, updated_by) VALUES ('brand', 'fruits', '四季水果精选', 12, 1, '');
INSERT IGNORE INTO miban_product_classification_options (dimension_key, option_key, label, sort_order, is_active, updated_by) VALUES ('brand', 'midaniang', '米大娘精选', 13, 1, '');
INSERT IGNORE INTO miban_product_classification_options (dimension_key, option_key, label, sort_order, is_active, updated_by) VALUES ('brand', 'wangka', '旺咔宠物口粮精选', 14, 1, '');
INSERT IGNORE INTO miban_product_classification_options (dimension_key, option_key, label, sort_order, is_active, updated_by) VALUES ('brand', 'amway', '安利日用精选', 15, 1, '');
INSERT IGNORE INTO miban_product_classification_options (dimension_key, option_key, label, sort_order, is_active, updated_by) VALUES ('brand', 'marykay', '玫琳凯美肤精选', 16, 1, '');
INSERT IGNORE INTO miban_product_classification_options (dimension_key, option_key, label, sort_order, is_active, updated_by) VALUES ('brand', 'nuskin', '如新美肤精选', 17, 1, '');
INSERT IGNORE INTO miban_product_classification_options (dimension_key, option_key, label, sort_order, is_active, updated_by) VALUES ('brand', 'jianghai', '江海鲜选', 18, 1, '');
INSERT IGNORE INTO miban_product_classification_dimensions (dimension_key, label, sort_order, is_active, updated_by) VALUES ('category', '品类', 1, 1, '');
INSERT IGNORE INTO miban_product_classification_options (dimension_key, option_key, label, sort_order, is_active, updated_by) VALUES ('category', '酒水', '酒水', 0, 1, '');
INSERT IGNORE INTO miban_product_classification_options (dimension_key, option_key, label, sort_order, is_active, updated_by) VALUES ('category', '食品', '食品', 1, 1, '');
INSERT IGNORE INTO miban_product_classification_options (dimension_key, option_key, label, sort_order, is_active, updated_by) VALUES ('category', '营养保健', '营养保健', 2, 1, '');
INSERT IGNORE INTO miban_product_classification_options (dimension_key, option_key, label, sort_order, is_active, updated_by) VALUES ('category', '美妆护肤', '美妆护肤', 3, 1, '');
INSERT IGNORE INTO miban_product_classification_options (dimension_key, option_key, label, sort_order, is_active, updated_by) VALUES ('category', '日用清洁', '日用清洁', 4, 1, '');
INSERT IGNORE INTO miban_product_classification_options (dimension_key, option_key, label, sort_order, is_active, updated_by) VALUES ('category', '宠物', '宠物', 5, 1, '');
INSERT IGNORE INTO miban_product_classification_options (dimension_key, option_key, label, sort_order, is_active, updated_by) VALUES ('category', '生鲜', '生鲜', 6, 1, '');
INSERT IGNORE INTO miban_product_classification_dimensions (dimension_key, label, sort_order, is_active, updated_by) VALUES ('nutrition', '营养成分', 2, 1, '');
INSERT IGNORE INTO miban_product_classification_options (dimension_key, option_key, label, sort_order, is_active, updated_by) VALUES ('nutrition', 'protein', '蛋白质', 0, 1, '');
INSERT IGNORE INTO miban_product_classification_options (dimension_key, option_key, label, sort_order, is_active, updated_by) VALUES ('nutrition', 'fat', '脂肪', 1, 1, '');
INSERT IGNORE INTO miban_product_classification_options (dimension_key, option_key, label, sort_order, is_active, updated_by) VALUES ('nutrition', 'carbs', '碳水', 2, 1, '');
INSERT IGNORE INTO miban_product_classification_options (dimension_key, option_key, label, sort_order, is_active, updated_by) VALUES ('nutrition', 'vitamins', '维生素', 3, 1, '');
INSERT IGNORE INTO miban_product_classification_options (dimension_key, option_key, label, sort_order, is_active, updated_by) VALUES ('nutrition', 'minerals', '矿物质', 4, 1, '');
INSERT IGNORE INTO miban_product_classification_options (dimension_key, option_key, label, sort_order, is_active, updated_by) VALUES ('nutrition', 'water', '水', 5, 1, '');
INSERT IGNORE INTO miban_product_classification_options (dimension_key, option_key, label, sort_order, is_active, updated_by) VALUES ('nutrition', 'fiber', '膳食纤维', 6, 1, '');
INSERT IGNORE INTO miban_product_classification_dimensions (dimension_key, label, sort_order, is_active, updated_by) VALUES ('origin', '产地', 2, 1, '');
INSERT IGNORE INTO miban_product_classification_options (dimension_key, option_key, label, sort_order, is_active, updated_by) VALUES ('origin', '中国', '中国', 0, 1, '');
INSERT IGNORE INTO miban_product_classification_options (dimension_key, option_key, label, sort_order, is_active, updated_by) VALUES ('origin', '西班牙', '西班牙', 1, 1, '');
INSERT IGNORE INTO miban_product_classification_options (dimension_key, option_key, label, sort_order, is_active, updated_by) VALUES ('origin', '法国', '法国', 2, 1, '');
INSERT IGNORE INTO miban_product_classification_options (dimension_key, option_key, label, sort_order, is_active, updated_by) VALUES ('origin', '德国', '德国', 3, 1, '');
INSERT IGNORE INTO miban_product_classification_options (dimension_key, option_key, label, sort_order, is_active, updated_by) VALUES ('origin', '比利时', '比利时', 4, 1, '');
INSERT IGNORE INTO miban_product_classification_options (dimension_key, option_key, label, sort_order, is_active, updated_by) VALUES ('origin', '荷兰', '荷兰', 5, 1, '');
INSERT IGNORE INTO miban_product_classification_options (dimension_key, option_key, label, sort_order, is_active, updated_by) VALUES ('origin', '意大利', '意大利', 6, 1, '');
INSERT IGNORE INTO miban_product_classification_options (dimension_key, option_key, label, sort_order, is_active, updated_by) VALUES ('origin', '瑞士', '瑞士', 7, 1, '');
INSERT IGNORE INTO miban_product_classification_options (dimension_key, option_key, label, sort_order, is_active, updated_by) VALUES ('origin', '挪威', '挪威', 8, 1, '');
INSERT IGNORE INTO miban_product_classification_options (dimension_key, option_key, label, sort_order, is_active, updated_by) VALUES ('origin', '美国', '美国', 9, 1, '');
INSERT IGNORE INTO miban_product_classification_options (dimension_key, option_key, label, sort_order, is_active, updated_by) VALUES ('origin', '全球', '全球采购', 10, 1, '');
INSERT IGNORE INTO miban_product_classification_dimensions (dimension_key, label, sort_order, is_active, updated_by) VALUES ('use', '用途', 3, 1, '');
INSERT IGNORE INTO miban_product_classification_options (dimension_key, option_key, label, sort_order, is_active, updated_by) VALUES ('use', '自用', '自用', 0, 1, '');
INSERT IGNORE INTO miban_product_classification_options (dimension_key, option_key, label, sort_order, is_active, updated_by) VALUES ('use', '送礼', '送礼', 1, 1, '');
INSERT IGNORE INTO miban_product_classification_options (dimension_key, option_key, label, sort_order, is_active, updated_by) VALUES ('use', '家庭', '家庭', 2, 1, '');
INSERT IGNORE INTO miban_product_classification_options (dimension_key, option_key, label, sort_order, is_active, updated_by) VALUES ('use', '日常', '日常', 3, 1, '');
INSERT IGNORE INTO miban_product_classification_dimensions (dimension_key, label, sort_order, is_active, updated_by) VALUES ('price', '价格', 4, 1, '');
INSERT IGNORE INTO miban_product_classification_options (dimension_key, option_key, label, sort_order, is_active, updated_by) VALUES ('price', '100元以下', '100元以下', 0, 1, '');
INSERT IGNORE INTO miban_product_classification_options (dimension_key, option_key, label, sort_order, is_active, updated_by) VALUES ('price', '100-300元', '100-300元', 1, 1, '');
INSERT IGNORE INTO miban_product_classification_options (dimension_key, option_key, label, sort_order, is_active, updated_by) VALUES ('price', '300-1000元', '300-1000元', 2, 1, '');
INSERT IGNORE INTO miban_product_classification_options (dimension_key, option_key, label, sort_order, is_active, updated_by) VALUES ('price', '1000元以上', '1000元以上', 3, 1, '');
