#!/usr/bin/env bash
# Source in the release shell. Never changes a database or signing configuration.
# Required: APP_DIR, RELEASE_DIR, CURRENT_DIST, EXPECTED_SHA, APP_PORT.
miban_install_rollback_guard() {
  test -f "$CURRENT_DIST/index.js" && test -f "$CURRENT_DIST/public/index.html" || return 1
  MIBAN_PREVIOUS_DIST="$CURRENT_DIST"
  MIBAN_RELEASE_SWITCHED=0
  trap miban_rollback_on_exit EXIT
}
miban_restart_existing_pm2() {
  sudo -u ubuntu env HOME=/home/ubuntu pm2 restart "$APP_DIR/ecosystem.config.cjs" --update-env
  sudo -u ubuntu env HOME=/home/ubuntu pm2 save
}
miban_rollback_on_exit() {
  local status=$?
  trap - EXIT
  if [ "$status" -ne 0 ] && [ "${MIBAN_RELEASE_SWITCHED:-0}" = 1 ]; then
    if [ "$(readlink -f "$APP_DIR/dist" 2>/dev/null || true)" != "$RELEASE_DIR" ]; then
      echo "ROLLBACK_SKIPPED: current release no longer belongs to this deployment" >&2
    elif [ ! -f "$MIBAN_PREVIOUS_DIST/index.js" ] || [ ! -f "$MIBAN_PREVIOUS_DIST/public/index.html" ]; then
      echo "ROLLBACK_FAILED: previous artifact unavailable" >&2
    else
      echo "Release health check failed; restoring previous verified artifact" >&2
      rm -f "$APP_DIR/.dist-rollback-$EXPECTED_SHA"
      if ! { ln -s "$MIBAN_PREVIOUS_DIST" "$APP_DIR/.dist-rollback-$EXPECTED_SHA" &&
        mv -Tf "$APP_DIR/.dist-rollback-$EXPECTED_SHA" "$APP_DIR/dist"; }; then
        echo "ROLLBACK_ATOMIC_SWITCH_FAILED" >&2
        exit "$status"
      fi
      if miban_restart_existing_pm2; then
        local attempt recovered=0
        for attempt in $(seq 1 12); do
          if curl -fsS --max-time 5 "http://127.0.0.1:${APP_PORT}/" >/dev/null 2>&1; then recovered=1; break; fi
          sleep 2
        done
        if [ "$recovered" = 1 ]; then echo "ROLLBACK_HTTP_OK: previous artifact restored"; else echo "ROLLBACK_HTTP_FAILED" >&2; fi
      else
        echo "ROLLBACK_PM2_FAILED" >&2
      fi
    fi
  fi
  exit "$status"
}
