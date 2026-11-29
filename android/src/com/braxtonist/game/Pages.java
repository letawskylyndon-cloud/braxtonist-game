package com.braxtonist.game;

import android.app.Activity;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.IOException;

/** Answers every request for the game's made-up address from the files packed under assets/www. */
class Pages extends WebViewClient {
  private final Activity app;

  Pages(Activity app) { this.app = app; }

  @Override
  public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
    if (!request.getUrl().toString().startsWith(MainActivity.HOME)) return null;
    String path = request.getUrl().getPath();
    if (path == null || path.equals("/")) path = "/index.html";
    try {
      return new WebResourceResponse(typeOf(path), text(path) ? "utf-8" : null, app.getAssets().open("www" + path));
    } catch (IOException e) {
      return new WebResourceResponse("text/plain", "utf-8", new ByteArrayInputStream(new byte[0]));
    }
  }

  private static boolean text(String p) {
    return p.endsWith(".html") || p.endsWith(".js") || p.endsWith(".css") || p.endsWith(".json");
  }

  private static String typeOf(String p) {
    if (p.endsWith(".html")) return "text/html";
    if (p.endsWith(".js")) return "text/javascript";
    if (p.endsWith(".css")) return "text/css";
    if (p.endsWith(".json")) return "application/json";
    if (p.endsWith(".woff2")) return "font/woff2";
    if (p.endsWith(".png")) return "image/png";
    if (p.endsWith(".jpg")) return "image/jpeg";
    return "application/octet-stream";
  }
}
