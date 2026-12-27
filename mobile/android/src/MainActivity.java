package cn.losenone.onething;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.DisplayCutout;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Collections;
import java.util.Scanner;

public final class MainActivity extends Activity {
    private static long lastRestart = Long.MIN_VALUE / 2;
    private WebView web;
    private String origin;
    private FrameLayout frame;
    private int statusBarHeight = -1;
    private boolean ready;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        try (Scanner input = new Scanner(getAssets().open("origin.txt"), "UTF-8")) {
            origin = input.nextLine();
        } catch (IOException error) {
            throw new IllegalStateException("Missing site configuration", error);
        }
        frame = new FrameLayout(this);
        web = new WebView(this);
        configureWindow();
        frame.setOnApplyWindowInsetsListener(this::applyInsets);
        frame.addView(web, new FrameLayout.LayoutParams(-1, -1));
        setContentView(frame);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setMediaPlaybackRequiresUserGesture(false);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override public void onPageCommitVisible(WebView view, String url) {
                ready = sameSite(Uri.parse(url));
                updatePageInsets();
            }

            @Override public void onPageFinished(WebView view, String url) {
                ready = sameSite(Uri.parse(url));
                updatePageInsets();
            }

            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (sameSite(uri)) return !"/".equals(uri.getPath());
                // Links to other sites belong in a browser, and only when someone tapped them.
                if ("https".equals(uri.getScheme()) && request.hasGesture()) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE));
                    } catch (ActivityNotFoundException ignored) { /* There is no browser to open it. */ }
                }
                return true;
            }

            // The system may take the page's process away while the app is in the background.
            // Unhandled, that ends the whole app. Everything that counts is in the local database.
            @Override public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                long now = SystemClock.elapsedRealtime();
                if (detail.didCrash() && now - lastRestart < 10_000) return false;
                lastRestart = now;
                ready = false;
                web = null;
                frame.removeView(view);
                view.destroy();
                recreate();
                return true;
            }

            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (!sameSite(uri)) return missing();
                String path = uri.getEncodedPath();
                // Only the API goes over the network, with WebView's own HTTPS cookies.
                if ("/api".equals(path) || path.startsWith("/api/")) return null;
                if ("/".equals(path)) path = "/index.html";
                if (!"GET".equals(request.getMethod()) || path.contains("..")
                        || !path.matches("/[a-zA-Z0-9._/-]+")) return missing();
                try {
                    InputStream stream = getAssets().open("web" + path);
                    return new WebResourceResponse(mime(path), "UTF-8", 200, "OK",
                            Collections.singletonMap("Cache-Control", "no-store"), stream);
                } catch (IOException error) { return missing(); }
            }
        });
        web.loadUrl(origin + "/");
    }

    // Only the artwork extends behind the status icons. The web layout uses
    // the actual inset for controls, including when the tablet is rotated.
    private void configureWindow() {
        boolean night = (getResources().getConfiguration().uiMode
                & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        int paper = night ? 0xff1b1920 : 0xfff3e9e7;
        frame.setBackgroundColor(paper);
        web.setBackgroundColor(paper);
        if (Build.VERSION.SDK_INT < 35) {
            getWindow().setStatusBarColor(Color.TRANSPARENT);
            getWindow().setNavigationBarColor(paper);
        }
        if (Build.VERSION.SDK_INT >= 29) {
            getWindow().setStatusBarContrastEnforced(false);
        }
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
        }
        updateIcons(night);
    }

    private void updateIcons(boolean night) {
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController controller = getWindow().getInsetsController();
            int light = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                    | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            if (controller != null) controller.setSystemBarsAppearance(night ? 0 : light, light);
        } else {
            int layout = View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION;
            int light = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            getWindow().getDecorView().setSystemUiVisibility(layout | (night ? 0 : light));
        }
    }

    private WindowInsets applyInsets(View view, WindowInsets insets) {
        int top;
        if (Build.VERSION.SDK_INT >= 30) {
            android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars()
                    | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
            view.setPadding(bars.left, 0, bars.right, bars.bottom);
            top = bars.top;
        } else {
            int left = insets.getSystemWindowInsetLeft();
            int right = insets.getSystemWindowInsetRight();
            int bottom = insets.getSystemWindowInsetBottom();
            top = insets.getSystemWindowInsetTop();
            if (Build.VERSION.SDK_INT >= 28) {
                DisplayCutout cutout = insets.getDisplayCutout();
                if (cutout != null) {
                    left = Math.max(left, cutout.getSafeInsetLeft());
                    right = Math.max(right, cutout.getSafeInsetRight());
                    top = Math.max(top, cutout.getSafeInsetTop());
                    bottom = Math.max(bottom, cutout.getSafeInsetBottom());
                }
            }
            view.setPadding(left, 0, right, bottom);
        }
        if (statusBarHeight != top) {
            statusBarHeight = top;
            updatePageInsets();
        }
        return Build.VERSION.SDK_INT >= 30 ? WindowInsets.CONSUMED
                : insets.consumeSystemWindowInsets().consumeStableInsets();
    }

    private void updatePageInsets() {
        if (web == null || !ready || statusBarHeight < 0) return;
        // No native bridge. Pass just a pixel count to the bundled document.
        web.evaluateJavascript("document.documentElement.style.setProperty('--android-top', Math.ceil("
                + statusBarHeight + " / window.devicePixelRatio) + 'px');"
                + "matchMedia('(prefers-color-scheme: dark)').matches", dark -> {
            if (!isDestroyed()) updateIcons("true".equals(dark));
        });
    }

    @Override public void onConfigurationChanged(Configuration config) {
        super.onConfigurationChanged(config);
        if (web == null) return;
        configureWindow();
        frame.requestApplyInsets();
        web.post(this::updatePageInsets);
    }

    private boolean sameSite(Uri uri) {
        return "https".equals(uri.getScheme()) && origin.equals("https://" + uri.getEncodedAuthority());
    }

    private static WebResourceResponse missing() {
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
                Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
    }

    private static String mime(String path) {
        if (path.endsWith(".html")) return "text/html";
        if (path.endsWith(".js")) return "text/javascript";
        if (path.endsWith(".css")) return "text/css";
        if (path.endsWith(".woff2")) return "font/woff2";
        if (path.endsWith(".mp3")) return "audio/mpeg";
        if (path.endsWith(".png")) return "image/png";
        if (path.endsWith(".svg")) return "image/svg+xml";
        return "application/octet-stream";
    }

    @Override protected void onResume() {
        super.onResume();
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (web != null) web.onResume();
    }

    @Override protected void onPause() {
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (web != null) web.onPause();
        // Cookies are otherwise written now and then, so a sign-in could be lost with the process.
        CookieManager.getInstance().flush();
        super.onPause();
    }

    @Override public void onBackPressed() {
        if (web == null || !ready) { moveTaskToBack(true); return; }
        // The page closes what is open or returns to the timer. Otherwise the app steps aside, still running.
        web.evaluateJavascript("Boolean(window.oneThingBack && window.oneThingBack())", handled -> {
            if (!"true".equals(handled)) moveTaskToBack(true);
        });
    }

    @Override protected void onDestroy() {
        if (web != null) {
            frame.removeView(web);
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}
