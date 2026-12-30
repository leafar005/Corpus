package com.rafaelcasado.corpus.corpus;

import static androidx.test.platform.app.InstrumentationRegistry.getInstrumentation;
import static org.junit.Assert.*;

import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.net.Uri;
import android.os.Build;
import android.os.SystemClock;
import android.view.KeyEvent;
import androidx.appcompat.app.AppCompatDelegate;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.lifecycle.Lifecycle;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import java.util.UUID;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.TimeUnit;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;

/** Run against a debug build with the CI fixtures on an isolated Android emulator. */
@RunWith(AndroidJUnit4.class)
public class CorpusAndroidTest {
    private final Context context = getInstrumentation().getTargetContext();

    private String evaluate(ActivityScenario<MainActivity> activity, String js) throws Exception {
        ArrayBlockingQueue<String> response = new ArrayBlockingQueue<>(1);
        activity.onActivity(a -> a.getBridge().getWebView().evaluateJavascript(js,
            value -> response.offer(String.valueOf(value))));
        String value = response.poll(5, TimeUnit.SECONDS);
        assertNotNull("El WebView no respondió", value);
        return value;
    }

    private void await(ActivityScenario<MainActivity> activity, String condition) throws Exception {
        long end = SystemClock.elapsedRealtime() + 20000;
        do {
            if ("true".equals(evaluate(activity, "Boolean(" + condition + ")"))) return;
            SystemClock.sleep(150);
        } while (SystemClock.elapsedRealtime() < end);
        fail("No se cumplió " + condition + " en " + evaluate(activity, "location.pathname"));
    }

    private Intent link(String path) {
        return new Intent(Intent.ACTION_VIEW, Uri.parse("corpus://app" + path), context, MainActivity.class)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    }

    private Intent emailLink(String path) {
        return new Intent(Intent.ACTION_VIEW, Uri.parse("https://corpus-games.vercel.app" + path), context, MainActivity.class)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    }

    @Test public void resumeKeepsLoginFormAndNotifiesWebView() throws Exception {
        try (ActivityScenario<MainActivity> activity = ActivityScenario.launch(link("/cuenta/entrar"))) {
            await(activity, "document.querySelector('input[name=email]')");
            evaluate(activity, "window.addEventListener('corpus:resume', () => window.resumed = true, {once:true})");
            evaluate(activity, "document.querySelector('input[name=email]').value = 'android@corpus.test'");
            activity.moveToState(Lifecycle.State.CREATED);
            activity.moveToState(Lifecycle.State.RESUMED);
            await(activity, "window.resumed");
            assertEquals("\"android@corpus.test\"", evaluate(activity, "document.querySelector('input[name=email]').value"));
        }
    }

    @Test public void webViewMatchesSystemAndCreatesNotificationChannel() throws Exception {
        try (ActivityScenario<MainActivity> activity = ActivityScenario.launch(link("/cuenta/entrar"))) {
            await(activity, "document.documentElement.dataset.theme === 'system' && location.pathname === '/cuenta/entrar'");
            int mode = context.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
            boolean night = mode == Configuration.UI_MODE_NIGHT_YES;
            assertEquals(String.valueOf(night), evaluate(activity, "matchMedia('(prefers-color-scheme: dark)').matches"));
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                NotificationManager manager = context.getSystemService(NotificationManager.class);
                long end = SystemClock.elapsedRealtime() + 5000;
                while (manager.getNotificationChannel("corpus_default") == null && SystemClock.elapsedRealtime() < end) {
                    SystemClock.sleep(100);
                }
                assertNotNull(manager.getNotificationChannel("corpus_default"));
            }
        }
    }

    @Test public void barIconsFollowThemeChangesWithoutRestart() throws Exception {
        try (ActivityScenario<MainActivity> activity = ActivityScenario.launch(link("/cuenta/entrar"))) {
            await(activity, "location.pathname === '/cuenta/entrar' && document.querySelector('input[name=email]')");
            // Only override the Activity. WebView's media query follows the device-wide mode.
            for (int mode : new int[]{AppCompatDelegate.MODE_NIGHT_YES, AppCompatDelegate.MODE_NIGHT_NO}) {
                activity.onActivity(a -> a.getDelegate().setLocalNightMode(mode));
                boolean light = mode == AppCompatDelegate.MODE_NIGHT_NO;
                activity.onActivity(a -> {
                    int uiMode = a.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
                    assertEquals(light ? Configuration.UI_MODE_NIGHT_NO : Configuration.UI_MODE_NIGHT_YES, uiMode);
                    WindowInsetsControllerCompat bars =
                        WindowCompat.getInsetsController(a.getWindow(), a.getWindow().getDecorView());
                    assertEquals(light, bars.isAppearanceLightStatusBars());
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        assertEquals(light, bars.isAppearanceLightNavigationBars());
                    }
                });
            }
            await(activity, "location.pathname === '/cuenta/entrar' && document.querySelector('input[name=email]')");
        }
    }

    @Test public void signedOutAccountRedirectsToGuestHome() throws Exception {
        try (ActivityScenario<MainActivity> activity = ActivityScenario.launch(link("/cuenta/entrar"))) {
            await(activity, "document.querySelector('input[name=email]')");
            context.startActivity(link("/cuenta"));
            await(activity, "location.pathname === '/inicio' && document.querySelector('a[href=\"/cuenta/entrar\"]')");
        }
    }

    @Test public void coldAndWarmEmailErrorsAreConsumed() throws Exception {
        String invalid = "location.pathname === '/cuenta/enlace-invalido' && !location.search && !location.hash";
        try (ActivityScenario<MainActivity> activity = ActivityScenario.launch(emailLink("/?error=expired"))) {
            await(activity, invalid);
            context.startActivity(link("/cuenta/recuperar"));
            await(activity, "location.pathname === '/cuenta/recuperar' && document.querySelector('input[name=email]')");
            context.startActivity(emailLink("/auth/confirmar#error_code=otp_expired"));
            await(activity, invalid);
            await(activity, "document.querySelector('a[href=\"/cuenta/recuperar\"]')");
        }
    }

    @Test public void coldAndWarmLinksAndSystemBack() throws Exception {
        // Only the android-fixture build uses this project key. The server is not involved.
        String key = "sb-supabase-auth-token";
        String old = "flutter." + key;
        SharedPreferences flutter = context.getSharedPreferences("FlutterSharedPreferences", 0);
        SharedPreferences current = context.getSharedPreferences("corpus.session.v1", 0);
        assertFalse("Se necesita un emulador limpio", flutter.contains(old) || current.contains(key));
        JSONObject user = new JSONObject().put("id", UUID.randomUUID().toString()).put("email", "android@corpus.test");
        String raw = new JSONObject().put("access_token", "fixture-access")
            .put("refresh_token", "fixture-refresh").put("expires_at", System.currentTimeMillis() / 1000 + 3600)
            .put("user", user).toString();
        assertTrue(flutter.edit().putString(old, raw).commit());
        try (ActivityScenario<MainActivity> activity = ActivityScenario.launch(link("/cuenta"))) {
            await(activity, "location.pathname === '/cuenta' && document.querySelector('a[href=\"/cuenta/correo\"]')");
            assertEquals("\"android\"", evaluate(activity, "Capacitor.getPlatform()"));
            context.startActivity(link("/ajustes"));
            await(activity, "location.pathname === '/ajustes' && document.querySelector('a[aria-label=\"Apariencia\"]')");
            assertEquals("false", evaluate(activity, "!!document.querySelector('a[href*=\"seccion=instalar\"]')"));
            evaluate(activity, "document.querySelector('a[aria-label=\"Apariencia\"]').click()");
            await(activity, "location.search.includes('seccion=apariencia') && document.querySelector('select') && history.state.idx >= 2");
            getInstrumentation().sendKeyDownUpSync(KeyEvent.KEYCODE_BACK);
            await(activity, "location.pathname === '/ajustes' && !location.search && document.querySelector('a[aria-label=\"Apariencia\"]')");
            getInstrumentation().sendKeyDownUpSync(KeyEvent.KEYCODE_BACK);
            await(activity, "location.pathname === '/cuenta'");
        } finally {
            flutter.edit().remove(old).commit();
            current.edit().remove(key).remove("owner." + key).remove("push." + key).commit();
        }
    }

    @Test public void migratesFlutterSessionToAndroidKeystore() throws Exception {
        String id = UUID.randomUUID().toString();
        String key = "sb-" + id + "-auth-token";
        String old = "flutter." + key;
        SharedPreferences flutter = context.getSharedPreferences("FlutterSharedPreferences", 0);
        SharedPreferences current = context.getSharedPreferences("corpus.session.v1", 0);
        String raw = new JSONObject().put("access_token", "fixture-access")
            .put("refresh_token", "fixture-refresh").put("user", new JSONObject().put("id", id)).toString();
        assertTrue(flutter.edit().putString(old, raw).commit());
        try (ActivityScenario<MainActivity> activity = ActivityScenario.launch(link("/cuenta/entrar"))) {
            await(activity, "location.pathname === '/cuenta/entrar' && window.Capacitor && Capacitor.isPluginAvailable('CorpusSession')");
            String plugin = "Capacitor.Plugins.CorpusSession.storage";
            String read = plugin + "({op:'get',key:'" + key + "'})";
            evaluate(activity, read + ".then(r => window.firstRead = r.value)");
            await(activity, "window.firstRead === " + JSONObject.quote(raw));
            assertFalse(flutter.contains(old));
            assertEquals(id, current.getString("owner." + key, null));
            assertEquals(id, current.getString("push." + key, null));
            String encrypted = current.getString(key, null);
            assertNotNull(encrypted);
            assertFalse(encrypted.contains("fixture-access"));
            assertFalse(encrypted.contains("fixture-refresh"));
            evaluate(activity, read + ".then(r => window.secondRead = r.value)");
            await(activity, "window.secondRead === window.firstRead");
            evaluate(activity, plugin + "({op:'remove',key:'" + key + "'}).then(() => window.removed = true)");
            await(activity, "window.removed");
            assertFalse(current.contains(key));
        } finally {
            flutter.edit().remove(old).commit();
            current.edit().remove(key).remove("owner." + key).remove("push." + key).commit();
        }
    }
}
