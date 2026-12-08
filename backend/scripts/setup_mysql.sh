#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SQL_FILE="$SCRIPT_DIR/init_mysql.sql"

echo "This will create the MySQL database 'maa_singha_bahini' and app user 'msb_user'."
echo "Enter your MySQL administrator credentials when prompted."
echo

mysql -u "${MYSQL_ROOT_USER:-root}" -p < "$SQL_FILE"

echo
echo "MySQL database is ready."
echo "Test it with:"
echo "  mysql -u msb_user -p maa_singha_bahini -e 'SHOW TABLES;'"
