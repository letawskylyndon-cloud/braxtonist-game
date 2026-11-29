package com.braxtonist.game;

import android.app.Activity;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.Toast;

/** The whole app: one full-screen web view showing the game, which is packed inside the app under assets/www. */
public class MainActivity extends Activity {
  // A made-up address. Every request for it is answered from the packed files, so the game runs with no connection.
  static final String HOME = "https://braxtonist.game/";
  private WebView web;
  private long lastBack;

  @Override
  protected void onCreate(Bundle saved) {
    super.onCreate(saved);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    web = new WebView(this);
    web.setBackgroundColor(0xff000000);
    web.setOverScrollMode(View.OVER_SCROLL_NEVER);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setMediaPlaybackRequiresUserGesture(false);
    web.setWebViewClient(new Pages(this));
    setContentView(web);
    if (saved == null) web.loadUrl(HOME + "index.html");
    else web.restoreState(saved);
  }

  // hide the status and navigation bars; a swipe from the edge brings them back for a moment
  private void fullScreen() {
    getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN
        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
  }

  @Override
  public void onWindowFocusChanged(boolean focused) {
    super.onWindowFocusChanged(focused);
    if (focused) fullScreen();
  }

  @Override
  protected void onSaveInstanceState(Bundle out) {
    super.onSaveInstanceState(out);
    web.saveState(out);
  }

  @Override
  protected void onPause() {
    super.onPause();
    // pause the game when the app is put away
    web.evaluateJavascript("if (document.body.dataset.mode === 'play') window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP' }));", null);
    web.onPause();
    web.pauseTimers();
  }

  @Override
  protected void onResume() {
    super.onResume();
    web.resumeTimers();
    web.onResume();
    fullScreen();
  }

  // Back once is easy to hit by accident in the middle of a fight, so it takes two presses to leave.
  @Override
  public void onBackPressed() {
    long now = System.currentTimeMillis();
    if (now - lastBack < 2000) { finish(); return; }
    lastBack = now;
    Toast.makeText(this, "Press back again to exit", Toast.LENGTH_SHORT).show();
  }

  @Override
  protected void onDestroy() {
    web.destroy();
    super.onDestroy();
  }
}
