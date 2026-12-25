package com.bonzz.suarakomik;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.IOException;
import java.io.OutputStream;

public class MainActivity extends Activity {
    private static final String HOST = "app.local";
    private static final int REQ_SAVE = 7;
    private WebView web;
    private byte[] pending;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        // Layar tidak akan mati selama aplikasi ini tampil.
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        web = new WebView(this);
        setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setTextZoom(100);
        web.addJavascriptInterface(new Bridge(), "Android");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (!HOST.equals(u.getHost())) return null;
                String path = u.getPath().substring(1);
                String mime = path.endsWith(".html") ? "text/html"
                        : path.endsWith(".css") ? "text/css"
                        : path.endsWith(".js") ? "application/javascript"
                        : path.endsWith(".woff2") ? "font/woff2" : "text/plain";
                try {
                    return new WebResourceResponse(mime, "UTF-8", getAssets().open(path));
                } catch (IOException e) {
                    return null;
                }
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                return !HOST.equals(r.getUrl().getHost());
            }
        });
        web.loadUrl("https://" + HOST + "/index.html");
    }

    private class Bridge {
        @JavascriptInterface
        public void saveMp3(String base64, String name) {
            byte[] data = Base64.decode(base64, Base64.DEFAULT);
            String safe = name.replaceAll("[^A-Za-z0-9_\\-]", "_") + ".mp3";
            runOnUiThread(() -> save(data, safe));
        }
    }

    private void save(byte[] data, String name) {
        if (Build.VERSION.SDK_INT >= 29) {
            ContentValues cv = new ContentValues();
            cv.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
            cv.put(MediaStore.MediaColumns.MIME_TYPE, "audio/mpeg");
            cv.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
            ContentResolver cr = getContentResolver();
            Uri uri = cr.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
            write(uri, data, "Tersimpan di folder Download: " + name);
        } else {
            pending = data;
            Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
            i.addCategory(Intent.CATEGORY_OPENABLE);
            i.setType("audio/mpeg");
            i.putExtra(Intent.EXTRA_TITLE, name);
            startActivityForResult(i, REQ_SAVE);
        }
    }

    private void write(Uri uri, byte[] data, String ok) {
        String msg = ok;
        try (OutputStream out = getContentResolver().openOutputStream(uri)) {
            out.write(data);
        } catch (Exception e) {
            msg = "Gagal menyimpan: " + e.getMessage();
        }
        Toast.makeText(this, msg, Toast.LENGTH_LONG).show();
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        if (req == REQ_SAVE && res == RESULT_OK && data != null && pending != null) {
            write(data.getData(), pending, "MP3 tersimpan");
        }
        pending = null;
    }

    @Override
    protected void onDestroy() {
        web.destroy();
        super.onDestroy();
    }
}
