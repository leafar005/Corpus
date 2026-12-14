#!/usr/bin/env bash
set -euo pipefail

# Compatibilidad con proyectos que conservan este comando de compilación en Vercel.
npm run build:hosting
