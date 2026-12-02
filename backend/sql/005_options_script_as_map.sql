-- 语义调整：options_script 作为数据集行映射脚本（非独立 optionsMode）
ALTER TABLE `form_field`
  MODIFY COLUMN `options_script` TEXT NULL COMMENT '数据集映射脚本：对每行 return {label,value}';
