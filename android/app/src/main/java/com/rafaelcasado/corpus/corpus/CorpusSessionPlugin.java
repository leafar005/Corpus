package com.rafaelcasado.corpus.corpus;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.Map;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import org.json.JSONObject;

@CapacitorPlugin(name = "CorpusSession")
public class CorpusSessionPlugin extends Plugin {
    private static final String ALIAS = "corpus.session.v1";
    private static final String STORE = "AndroidKeyStore";
    private static final String FORMAT = "AES/GCM/NoPadding";

    private SharedPreferences prefs(String name) {
        return getContext().getSharedPreferences(name, Context.MODE_PRIVATE);
    }

    private SecretKey key() throws Exception {
        KeyStore store = KeyStore.getInstance(STORE);
        store.load(null);
        if (store.containsAlias(ALIAS)) return (SecretKey) store.getKey(ALIAS, null);
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, STORE);
        generator.init(new KeyGenParameterSpec.Builder(ALIAS,
            KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setKeySize(256).setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
        return generator.generateKey();
    }

    private String seal(String name, String value) throws Exception {
        Cipher cipher = Cipher.getInstance(FORMAT);
        cipher.init(Cipher.ENCRYPT_MODE, key());
        cipher.updateAAD(name.getBytes(StandardCharsets.UTF_8));
        return Base64.encodeToString(cipher.getIV(), Base64.NO_WRAP) + ":" +
            Base64.encodeToString(cipher.doFinal(value.getBytes(StandardCharsets.UTF_8)), Base64.NO_WRAP);
    }

    private String open(String name, String encoded) throws Exception {
        String[] parts = encoded.split(":", 2);
        Cipher cipher = Cipher.getInstance(FORMAT);
        cipher.init(Cipher.DECRYPT_MODE, key(),
            new GCMParameterSpec(128, Base64.decode(parts[0], Base64.NO_WRAP)));
        cipher.updateAAD(name.getBytes(StandardCharsets.UTF_8));
        return new String(cipher.doFinal(Base64.decode(parts[1], Base64.NO_WRAP)), StandardCharsets.UTF_8);
    }

    @PluginMethod
    public void setTheme(PluginCall call) {
        String theme = call.getString("theme", "system");
        if (getActivity() instanceof MainActivity activity) {
            activity.runOnUiThread(() -> activity.applyThemeMode(theme));
        }
        call.resolve();
    }

    @PluginMethod
    public synchronized void storage(PluginCall call) {
        String name = call.getString("key", "");
        String op = call.getString("op", "");
        if (!name.matches("sb-[a-zA-Z0-9-]+-auth-token[-a-zA-Z0-9._:]*")) {
            call.reject("Clave de sesión desconocida.");
            return;
        }
        SharedPreferences current = prefs(ALIAS);
        SharedPreferences flutter = prefs("FlutterSharedPreferences");
        String old = name.endsWith("-auth-token-code-verifier")
            ? "flutter.supabase.auth.token-code-verifier" : "flutter." + name;
        try {
            JSObject result = new JSObject();
            if ("get".equals(op)) {
                String saved = current.getString(name, null);
                if (saved != null) {
                    result.put("value", open(name, saved));
                } else if (name.endsWith("-auth-token-code-verifier") && flutter.contains(old)) {
                    String verifier = flutter.getString(old, "");
                    if (verifier.matches("[a-zA-Z0-9._~-]{43,128}(/passwordRecovery)?")) {
                        // SharedPreferences contains the raw verifier. Supabase JS reads a JSON string.
                        String encoded = JSONObject.quote(verifier.replace("/passwordRecovery", "/recovery"));
                        if (!current.edit().putString(name, seal(name, encoded)).commit())
                            throw new IllegalStateException();
                        flutter.edit().remove(old).commit();
                        result.put("value", encoded);
                    }
                } else if (name.endsWith("-auth-token") && flutter.contains(old)) {
                    String raw = flutter.getString(old, null);
                    JSONObject session = new JSONObject(raw);
                    if (session.has("access_token") && session.has("refresh_token") && session.has("user")) {
                        // Remember the original owner for pending Flutter preferences across restarts.
                        if (!current.edit().putString(name, seal(name, raw))
                            .putString("owner." + name, session.getJSONObject("user").getString("id"))
                            .putString("push." + name, session.getJSONObject("user").getString("id"))
                            .commit()) throw new IllegalStateException();
                        flutter.edit().remove(old).commit();
                        result.put("value", raw);
                    }
                }
            } else if ("set".equals(op)) {
                if (!current.edit().putString(name, seal(name, call.getString("value"))).commit())
                    throw new IllegalStateException();
                flutter.edit().remove(old).apply();
            } else if ("remove".equals(op)) {
                flutter.edit().remove(old).commit();
                if (!current.edit().remove(name).commit()) throw new IllegalStateException();
            } else if ("pendingPush".equals(op)) {
                result.put("owner", current.getString("push." + name, ""));
            } else if ("finishPush".equals(op)) {
                if (!current.edit().remove("push." + name).commit()) throw new IllegalStateException();
            } else if ("legacy".equals(op)) {
                result.put("owner", current.getString("owner." + name, "guest"));
                JSObject fields = new JSObject();
                for (Map.Entry<String, ?> entry : flutter.getAll().entrySet()) {
                    String k = entry.getKey();
                    if (k.matches("flutter\\.(theme_mode|theme_color|mobile_grid_columns|floating_mobile_nav|localize_links|time_source_pref|home_sections_order|home_sections_hidden|info_tab_order|info_tab_hidden|anticipated_countdown_style|wishlist_countdown_style|home_bundles_ending_soon_days|user_settings_dirty|user_settings_pending_json)"))
                        fields.put(k.substring(8), entry.getValue());
                }
                result.put("fields", fields);
            } else {
                call.reject("Operación de sesión desconocida.");
                return;
            }
            call.resolve(result);
        } catch (Exception failure) {
            call.reject("No se pudo acceder a la sesión protegida.");
        }
    }
}
