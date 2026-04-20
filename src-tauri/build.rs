fn main() {
    tauri_build::try_build(
        tauri_build::Attributes::new().plugin(
            "exoplayer",
            tauri_build::InlinedPlugin::new()
                .commands(&["play_tv"])
                .default_permission(tauri_build::DefaultPermissionRule::AllowAllCommands),
        ),
    )
    .unwrap();
}
