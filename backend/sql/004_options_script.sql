-- 字段库：数据集行映射脚本（对每行 return {label,value}）
ALTER TABLE `form_field`
  ADD COLUMN `options_script` TEXT NULL COMMENT '数据集映射脚本：对每行 return {label,value}' AFTER `label_template`;
