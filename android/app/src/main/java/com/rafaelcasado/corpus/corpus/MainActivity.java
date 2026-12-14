package com.rafaelcasado.corpus.corpus;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override public void onCreate(Bundle state) {
        registerPlugin(CorpusSessionPlugin.class);
        super.onCreate(state);
    }
}
