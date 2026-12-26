package com.rafaelcasado.corpus.corpus;

import android.content.res.Configuration;
import android.os.Bundle;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private String themeMode = "system";

    @Override public void onCreate(Bundle state) {
        registerPlugin(CorpusSessionPlugin.class);
        super.onCreate(state);
    }

    void applyThemeMode(String mode) {
        if ("light".equals(mode) || "dark".equals(mode) || "black".equals(mode)) {
            themeMode = mode;
        } else {
            themeMode = "system";
        }
        updateSystemBars(getResources().getConfiguration());
    }

    private void updateSystemBars(Configuration config) {
        boolean light = "light".equals(themeMode)
            || (!"dark".equals(themeMode) && !"black".equals(themeMode)
                && (config.uiMode & Configuration.UI_MODE_NIGHT_MASK) != Configuration.UI_MODE_NIGHT_YES);
        WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        bars.setAppearanceLightStatusBars(light);
        bars.setAppearanceLightNavigationBars(light);
    }

    @Override public void onConfigurationChanged(Configuration config) {
        super.onConfigurationChanged(config);
        // Capacitor reapplies the icon style resolved at startup, even after a theme change.
        updateSystemBars(config);
    }
}
