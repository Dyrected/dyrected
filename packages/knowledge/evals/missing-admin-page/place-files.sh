#!/usr/bin/env bash
set -eu
cp -R "$(dirname "$0")/../fixtures/next-forms-missing/." .
[ -f env.txt ] && mv env.txt .env
true
