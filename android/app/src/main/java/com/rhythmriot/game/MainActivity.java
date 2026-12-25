package com.rhythmriot.game;

import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.ViewParent;
import android.view.Window;

import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.BridgeActivity;

/**
 * Apps that target Android 15+ are always drawn edge to edge, so without this the web view would
 * slide under the status bar, the camera cutout and the gesture bar, hiding the top of each screen
 * and the bottom buttons. We go edge to edge on every Android version (so the layout is the same
 * everywhere), let the game's own night-sky color show behind the bars, and pad the web view by
 * exactly the space the system bars, the cutout and the on-screen keyboard take up.
 */
public class MainActivity extends BridgeActivity {

    private static final int NIGHT_SKY = Color.parseColor("#05060f");

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        Window window = getWindow();
        WindowCompat.setDecorFitsSystemWindows(window, false);
        window.getDecorView().setBackgroundColor(NIGHT_SKY);
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM) {
            // Ignored from Android 15 on, where the bars are always transparent.
            window.setStatusBarColor(Color.TRANSPARENT);
            window.setNavigationBarColor(Color.TRANSPARENT);
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            // No grey scrim behind 3-button navigation: the game's background shows through.
            window.setNavigationBarContrastEnforced(false);
        }

        // Light status bar and navigation icons on the dark game background.
        WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(window, window.getDecorView());
        bars.setAppearanceLightStatusBars(false);
        bars.setAppearanceLightNavigationBars(false);

        if (getBridge() == null || getBridge().getWebView() == null) return;
        View webView = getBridge().getWebView();
        ViewParent parent = webView.getParent();
        final View host = parent instanceof View ? (View) parent : webView;
        host.setBackgroundColor(NIGHT_SKY);

        ViewCompat.setOnApplyWindowInsetsListener(host, (v, insets) -> {
            Insets safe = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            Insets ime = insets.getInsets(WindowInsetsCompat.Type.ime());
            v.setPadding(safe.left, safe.top, safe.right, Math.max(safe.bottom, ime.bottom));
            // The web view now sits fully inside the safe area, so nothing is left for it to inset.
            return WindowInsetsCompat.CONSUMED;
        });
        ViewCompat.requestApplyInsets(host);
    }
}
