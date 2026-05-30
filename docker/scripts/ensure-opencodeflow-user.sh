#!/bin/sh
# 幂等创建/更新 opencodeflow 用户，确保密码与 DB_PASSWORD 一致
# 解决已有 mysql-data 卷时，首次 init 创建的用户密码与当前 .env 不一致问题

set -e

ROOT_PWD="${MYSQL_ROOT_PASSWORD:-rootpassword}"
DB_PASS="${DB_PASSWORD:-opencodeflow}"

# MySQL 中单引号需转义为 ''；用 printf 避免密码中 $ 等被 shell 解析
DB_PASS_ESC=$(printf '%s' "$DB_PASS" | sed "s/'/''/g")

echo "[db-ensure-user] Creating/updating opencodeflow user..."
# 使用 DROP + CREATE 保证密码同步（兼容性优于 CREATE IF NOT EXISTS + ALTER）
mysql -h 127.0.0.1 -uroot -p"$ROOT_PWD" -e "
CREATE DATABASE IF NOT EXISTS opencodeflow;
DROP USER IF EXISTS 'opencodeflow'@'%';
CREATE USER 'opencodeflow'@'%' IDENTIFIED BY '${DB_PASS_ESC}';
GRANT ALL PRIVILEGES ON opencodeflow.* TO 'opencodeflow'@'%';
FLUSH PRIVILEGES;
"
echo "[db-ensure-user] Done"
