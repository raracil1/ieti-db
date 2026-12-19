mod commands;
mod db;
pub mod teacher_auth;

use db::AppState;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(AppState::new())
        .invoke_handler(tauri::generate_handler![
            commands::open_database,
            commands::close_database,
            commands::refresh_database,
            commands::create_sample_database,
            commands::list_table_columns,
            commands::list_table_indexes,
            commands::list_foreign_keys,
            commands::get_metadata,
            commands::set_metadata,
            commands::teacher_access_configured,
            commands::unlock_teacher_mode,
            commands::lock_teacher_mode,
            commands::create_relation,
            commands::fetch_rows,
            commands::count_rows,
            commands::run_query,
            commands::create_table,
            commands::drop_table,
            commands::rename_table,
            commands::add_column,
            commands::rename_column,
            commands::drop_column,
            commands::create_index,
            commands::drop_index,
            commands::insert_row,
            commands::update_cell,
            commands::undo_cell_edit,
            commands::import_blob,
            commands::export_blob,
            commands::open_file_reference,
            commands::delete_rows,
            commands::export_table_csv,
            commands::import_csv,
            commands::backup_database,
            commands::integrity_check,
            commands::vacuum_database,
            commands::start_practice,
            commands::reset_practice,
            commands::stop_practice,
            commands::run_practice_query,
            commands::save_learning_file,
            commands::read_learning_file,
        ])
        .run(tauri::generate_context!())
        .expect("error al iniciar Ieti-db");
}
