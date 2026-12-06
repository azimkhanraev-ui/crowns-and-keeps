use tauri::AppHandle;
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons};
use tauri_plugin_updater::UpdaterExt;

/// Точка входа настольного приложения. Игра целиком — статическая сборка apps/client;
/// здесь только окно и автообновление.
pub fn run() {
    // На части Linux-драйверов WebKitGTK рисует пустое окно с DMA-BUF рендерером.
    #[cfg(target_os = "linux")]
    if std::env::var_os("WEBKIT_DISABLE_DMABUF_RENDERER").is_none() {
        std::env::set_var("WEBKIT_DISABLE_DMABUF_RENDERER", "1");
    }

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(|app| {
            let handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                if let Err(err) = check_for_update(handle).await {
                    // Нет сети или релиза — тихо продолжаем, игра работает офлайн.
                    eprintln!("update check skipped: {err}");
                }
            });
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running Crowns and Keeps");
}

async fn check_for_update(app: AppHandle) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
    let Some(update) = app.updater()?.check().await? else {
        return Ok(());
    };
    let version = update.version.clone();
    let dialog_app = app.clone();
    let accepted = tauri::async_runtime::spawn_blocking(move || {
        dialog_app
            .dialog()
            .message(format!(
                "Доступна новая версия {version}. Скачать и установить сейчас?\nA new version {version} is available. Install it now?"
            ))
            .title("Короны и Крепости")
            .buttons(MessageDialogButtons::OkCancel)
            .blocking_show()
    })
    .await?;
    if accepted {
        update.download_and_install(|_, _| {}, || {}).await?;
        app.restart();
    }
    Ok(())
}
