package invalid.kiln.fury.offline;

import android.app.AlertDialog;
import android.os.Bundle;
import android.view.ViewGroup;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.core.app.ActivityCompat;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

public class MainActivity extends BridgeActivity {
    private static final String REOPENED = "fury.renderer.reopened";
    private boolean reopened;
    private boolean resumed;
    private boolean waiting;
    private AlertDialog prompt;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        reopened = savedInstanceState != null && savedInstanceState.getBoolean(REOPENED);
        bridgeBuilder.addWebViewListener(new WebViewListener() {
            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                rendererGone(view);
                return true;
            }
        });
        registerPlugin(FuryProfilePlugin.class);
        registerPlugin(FuryFocusPlugin.class);
        registerPlugin(FuryThermalPlugin.class);
        registerPlugin(FuryHapticsPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }

    @Override
    public void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        state.putBoolean(REOPENED, reopened);
    }

    private void rendererGone(WebView view) {
        if (isDestroyed() || bridge == null || bridge.getWebView() != view) return;
        // BridgeActivity forwards lifecycle calls only while it owns a bridge. Retire it now
        // so a background loss can't resume the dead view or keep its display listener alive.
        Bridge retired = bridge;
        bridge = null;
        if (view.getParent() instanceof ViewGroup parent) parent.removeView(view);
        if (activityDepth > 0) retired.onStop();
        retired.onDestroy();
        waiting = true;
        recover();
    }

    @Override
    public void onResume() {
        super.onResume();
        resumed = true;
        recover();
    }

    @Override
    public void onPause() {
        resumed = false;
        if (prompt != null) {
            prompt.dismiss();
            prompt = null;
        }
        super.onPause();
    }

    private boolean canReopen() {
        return waiting && resumed && !isFinishing() && !isDestroyed() && !isChangingConfigurations();
    }

    private void recover() {
        if (!canReopen() || prompt != null) return;
        // Loading the same page can reproduce a renderer crash. Allow one automatic
        // replacement per activity lineage, then require a local choice.
        if (!reopened) {
            reopen();
            return;
        }
        prompt = new AlertDialog.Builder(this)
            .setTitle(R.string.app_name)
            .setMessage(R.string.renderer_lost)
            .setCancelable(false)
            .setPositiveButton(R.string.reopen_game, (dialog, which) -> {
                if (dialog == prompt && canReopen()) reopen();
            })
            .setNegativeButton(R.string.close_game, (dialog, which) -> {
                if (dialog == prompt && canReopen()) finish();
            })
            .show();
    }

    private void reopen() {
        waiting = false;
        reopened = true;
        ActivityCompat.recreate(this);
    }
}
