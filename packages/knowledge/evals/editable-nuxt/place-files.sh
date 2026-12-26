#!/usr/bin/env bash
set -eu
cp -R "$(dirname "$0")/../fixtures/nuxt-static/." .
[ -f env.txt ] && mv env.txt .env
true
