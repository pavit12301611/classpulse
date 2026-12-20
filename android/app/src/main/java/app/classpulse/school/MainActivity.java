package app.classpulse.school;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.webkit.DownloadListener;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

public class MainActivity extends Activity {
    private static final String APP_URL = "https://classpulse-blond.vercel.app/?app=1";
    private static final String ALLOWED_HOST = "classpulse-blond.vercel.app";
    private static final String AUTH_SCHEME = "classpulse";
    private static final String AUTH_HOST = "auth";
    private static final int FILE_CHOOSER_REQ = 1001;

    private WebView webView;
    private ValueCallback<Uri[]> filePathCallback;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        applySystemBars();

        webView = new WebView(this);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        boolean darkMode = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK)
            == Configuration.UI_MODE_NIGHT_YES;
        webView.setBackgroundColor(Color.parseColor(darkMode ? "#131626" : "#EEF1F8"));
        setContentView(webView);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);

        String ua = settings.getUserAgentString();
        if (ua != null && !ua.contains("ClassPulseAPK")) {
            settings.setUserAgentString(ua + " ClassPulseAPK/1.2");
        }

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase();
                String host = uri.getHost() == null ? "" : uri.getHost().toLowerCase();
                String path = uri.getPath() == null ? "" : uri.getPath();

                // Returning OAuth callback deep link from Chrome -> load back in WebView with PKCE verifier intact
                if (AUTH_SCHEME.equals(scheme) && AUTH_HOST.equals(host)) {
                    String mapped = mapAuthCallbackToWebUrl(uri);
                    view.loadUrl(mapped);
                    return true;
                }

                // Launch Supabase OAuth authorize URLs in Chrome (Google blocks embedded WebViews with 403 disallowed_useragent)
                if ("https".equals(scheme) && host.endsWith(".supabase.co") && path.startsWith("/auth/v1/authorize")) {
                    openExternally(uri);
                    return true;
                }

                if ("https".equals(scheme) &&
                    (ALLOWED_HOST.equals(host) || host.endsWith(".supabase.co"))) {
                    return false;
                }

                openExternally(uri);
                return true;
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) {
                    showOfflinePage();
                }
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (filePathCallback != null) {
                    filePathCallback.onReceiveValue(null);
                }
                filePathCallback = callback;
                try {
                    Intent intent = params.createIntent();
                    startActivityForResult(intent, FILE_CHOOSER_REQ);
                    return true;
                } catch (ActivityNotFoundException e) {
                    filePathCallback = null;
                    return false;
                }
            }
        });

        webView.setDownloadListener(new DownloadListener() {
            @Override
            public void onDownloadStart(String url, String userAgent, String contentDisposition, String mimeType, long contentLength) {
                if (url != null) {
                    openExternally(Uri.parse(url));
                }
            }
        });

        String startUrl = resolveStartUrl(getIntent());
        webView.loadUrl(startUrl);
    }

    private String mapAuthCallbackToWebUrl(Uri callbackUri) {
        StringBuilder sb = new StringBuilder(APP_URL);
        String query = callbackUri.getEncodedQuery();
        if (query != null && !query.isEmpty()) {
            sb.append("&").append(query);
        }
        String fragment = callbackUri.getEncodedFragment();
        if (fragment != null && !fragment.isEmpty()) {
            sb.append("#").append(fragment);
        }
        return sb.toString();
    }

    private String resolveStartUrl(Intent intent) {
        if (intent != null && Intent.ACTION_VIEW.equals(intent.getAction()) && intent.getData() != null) {
            Uri data = intent.getData();
            String scheme = data.getScheme() == null ? "" : data.getScheme().toLowerCase();
            String host = data.getHost() == null ? "" : data.getHost().toLowerCase();

            if (AUTH_SCHEME.equals(scheme) && AUTH_HOST.equals(host)) {
                return mapAuthCallbackToWebUrl(data);
            }
            if ("https".equals(scheme) && ALLOWED_HOST.equals(host)) {
                return data.toString();
            }
        }
        return APP_URL;
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        String next = resolveStartUrl(intent);
        if (webView != null && !APP_URL.equals(next)) {
            webView.loadUrl(next);
        }
    }

    private void openExternally(Uri uri) {
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, uri);
            startActivity(intent);
        } catch (ActivityNotFoundException ignored) {
            // No handler installed on device
        }
    }

    private void showOfflinePage() {
        String html = "<!doctype html><html><head><meta name='viewport' content='width=device-width,initial-scale=1'>"
            + "<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;"
            + "font-family:system-ui,sans-serif;background:#EEF1F8;color:#171D30;padding:24px;text-align:center}"
            + ".card{background:#fff;padding:28px;border-radius:28px;box-shadow:0 16px 36px rgba(67,76,122,.14);max-width:340px}"
            + "button{margin-top:16px;padding:12px 24px;border:0;border-radius:999px;background:#4F46E5;color:#fff;"
            + "font-weight:700;font-size:15px}</style></head><body><div class='card'>"
            + "<h2 style='margin:0 0 8px'>No internet right now</h2>"
            + "<p style='margin:0;color:#4C5570;font-size:14px'>Connect once to sync your ClassPulse board, then tap retry.</p>"
            + "<button onclick=\"location.href='" + APP_URL + "'\">Retry</button>"
            + "</div></body></html>";
        webView.loadDataWithBaseURL(null, html, "text/html", "UTF-8", null);
    }

    private void applySystemBars() {
        Window window = getWindow();
        boolean dark = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK)
            == Configuration.UI_MODE_NIGHT_YES;
        int bg = Color.parseColor(dark ? "#131626" : "#EEF1F8");
        window.setStatusBarColor(bg);
        window.setNavigationBarColor(bg);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            View decor = window.getDecorView();
            int flags = decor.getSystemUiVisibility();
            if (dark) {
                flags &= ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
            } else {
                flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                if (dark) {
                    flags &= ~View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                } else {
                    flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                }
            }
            decor.setSystemUiVisibility(flags);
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == FILE_CHOOSER_REQ && filePathCallback != null) {
            Uri[] results = null;
            if (resultCode == RESULT_OK && data != null) {
                if (data.getClipData() != null && data.getClipData().getItemCount() > 0) {
                    int count = data.getClipData().getItemCount();
                    results = new Uri[count];
                    for (int i = 0; i < count; i++) {
                        results[i] = data.getClipData().getItemAt(i).getUri();
                    }
                } else if (data.getData() != null) {
                    results = new Uri[]{data.getData()};
                }
            }
            filePathCallback.onReceiveValue(results);
            filePathCallback = null;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        applySystemBars();
        if (webView != null) {
            boolean dark = (newConfig.uiMode & Configuration.UI_MODE_NIGHT_MASK)
                == Configuration.UI_MODE_NIGHT_YES;
            webView.setBackgroundColor(Color.parseColor(dark ? "#131626" : "#EEF1F8"));
        }
    }
}
