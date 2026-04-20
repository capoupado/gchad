package dev.fredol.open_tv

import android.app.Activity
import android.content.Intent
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.Plugin

@InvokeArg
class PlayTvArgs {
    lateinit var url: String
}

@TauriPlugin
class ExoPlayerPlugin(private val activity: Activity) : Plugin(activity) {

    @Command
    fun playTv(invoke: Invoke) {
        val args = invoke.parseArgs(PlayTvArgs::class.java)
        val intent = Intent(activity, PlayerActivity::class.java)
        intent.putExtra("url", args.url)
        activity.startActivity(intent)
        invoke.resolve()
    }
}
