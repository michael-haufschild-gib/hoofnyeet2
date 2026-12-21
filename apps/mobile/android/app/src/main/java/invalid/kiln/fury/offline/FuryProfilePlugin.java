package invalid.kiln.fury.offline;

import android.content.Context;
import android.content.SharedPreferences;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;
import java.util.Base64;
import java.util.UUID;
import org.json.JSONArray;
import org.json.JSONObject;

@CapacitorPlugin(name = "FuryProfile")
public final class FuryProfilePlugin extends Plugin {
    private static final class Keyboard implements FuryProfileStore.Settings {
        private static final String KEY = "hoof-and-yeet:fury:keyboard";
        private final SharedPreferences settings;

        Keyboard(Context context) {
            settings = context.getSharedPreferences("Fury", Context.MODE_PRIVATE);
        }

        @Override public byte[] read() {
            String value = settings.getString(KEY, null);
            return value == null ? null : Base64.getDecoder().decode(value);
        }

        @Override public void write(byte[] bytes) throws IOException {
            // A failed commit can leave identical bytes in RAM. Force a disk write on retry.
            boolean ok = settings.edit()
                .putString(KEY, Base64.getEncoder().encodeToString(bytes))
                .putString("attempt", UUID.randomUUID().toString())
                .commit();
            if (!ok) throw new IOException("Cannot sync preferences");
        }
    }

    // Capacitor serializes @PluginMethod calls on its plugin thread.
    private FuryProfileStore store;

    @PluginMethod
    public void load(PluginCall call) {
        store = null;
        try {
            Context context = getContext().getApplicationContext();
            FuryProfileStore files = new FuryProfileStore(context.getFilesDir().toPath().resolve("Fury"), new Keyboard(context));
            FuryProfileStore.Snapshot snapshot = files.load();
            JSONArray rows = new JSONArray();
            for (FuryProfileStore.Entry entry : snapshot.records) {
                JSObject row = new JSObject()
                    .put("key", entry.key)
                    .put("revision", entry.revision)
                    .put("text", entry.wireText(JSONObject.NULL));
                if (entry.blocked) row.put("blocked", true);
                rows.put(row);
            }
            store = files;
            call.resolve(new JSObject().put("generation", snapshot.generation).put("records", rows));
        } catch (IOException | RuntimeException error) {
            call.reject("Cannot read the local profile.");
        }
    }

    @PluginMethod
    public void commit(PluginCall call) {
        JSObject data = call.getData();
        long revision = FuryProfileStore.revision(data.opt("revision"));
        String status = store == null ? "blocked" : store.commitRequest(
            data.opt("generation"), data.opt("key"), data.opt("text"), JSONObject.NULL, revision
        );
        call.resolve(new JSObject().put("revision", revision).put("status", status));
    }
}
