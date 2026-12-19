use argon2::{
    password_hash::{rand_core::OsRng, PasswordHash, PasswordHasher, PasswordVerifier, SaltString},
    Argon2,
};
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::Path;
use std::process::Command;

const CONFIG_DIR: &str = "/etc/ieti-db";
const CONFIG_FILE: &str = "/etc/ieti-db/teacher-auth.phc";
pub const TEACHER_GROUP: &str = "ieti-db-teacher";

pub fn is_configured() -> bool {
    read_verifier().is_some_and(|value| PasswordHash::new(value.trim()).is_ok())
}

fn read_verifier() -> Option<String> {
    if !verifier_permissions_are_restricted() {
        return None;
    }
    fs::read_to_string(CONFIG_FILE)
        .ok()
        .filter(|value| !value.trim().is_empty())
}

#[cfg(unix)]
fn verifier_permissions_are_restricted() -> bool {
    use std::os::unix::fs::MetadataExt;
    let Ok(file) = fs::metadata(CONFIG_FILE) else {
        return false;
    };
    let Ok(directory) = fs::metadata(CONFIG_DIR) else {
        return false;
    };
    file.is_file()
        && directory.is_dir()
        && verifier_owner_and_modes_are_restricted(
            file.uid(),
            directory.uid(),
            file.gid(),
            directory.gid(),
            file.mode(),
            directory.mode(),
        )
}

fn verifier_owner_and_modes_are_restricted(
    file_uid: u32,
    directory_uid: u32,
    file_gid: u32,
    directory_gid: u32,
    file_mode: u32,
    directory_mode: u32,
) -> bool {
    file_uid == 0
        && directory_uid == 0
        && file_gid == directory_gid
        && file_mode & 0o7777 == 0o640
        && directory_mode & 0o7777 == 0o750
}

#[cfg(not(unix))]
fn verifier_permissions_are_restricted() -> bool {
    false
}

pub fn verify(password: &str) -> bool {
    let Some(encoded) = read_verifier() else {
        return false;
    };
    verify_encoded(password, encoded.trim())
}

pub fn verify_encoded(password: &str, encoded: &str) -> bool {
    let Ok(parsed) = PasswordHash::new(encoded.trim()) else {
        return false;
    };
    Argon2::default()
        .verify_password(password.as_bytes(), &parsed)
        .is_ok()
}

pub fn hash_password(password: &str) -> Result<String, String> {
    let salt = SaltString::generate(&mut OsRng);
    Argon2::default()
        .hash_password(password.as_bytes(), &salt)
        .map(|hash| hash.to_string())
        .map_err(|error| format!("No se pudo proteger la contraseña docente: {error}"))
}

fn assign_teacher_group(path: &Path) -> Result<(), String> {
    let status = Command::new("chgrp")
        .arg(TEACHER_GROUP)
        .arg(path)
        .status()
        .map_err(|error| format!("No se pudo ejecutar chgrp: {error}"))?;
    if status.success() {
        Ok(())
    } else {
        Err(format!(
            "No se pudo asignar el grupo {TEACHER_GROUP} a {}",
            path.display()
        ))
    }
}

#[cfg(unix)]
fn set_mode(path: &Path, mode: u32) -> Result<(), String> {
    use std::os::unix::fs::PermissionsExt;
    fs::set_permissions(path, fs::Permissions::from_mode(mode)).map_err(|error| {
        format!(
            "No se pudieron restringir los permisos de {}: {error}",
            path.display()
        )
    })
}

#[cfg(not(unix))]
fn set_mode(_path: &Path, _mode: u32) -> Result<(), String> {
    Ok(())
}

pub fn save_verifier(encoded: &str) -> Result<(), String> {
    if PasswordHash::new(encoded.trim()).is_err() {
        return Err("El verificador de contraseña no tiene un formato válido".into());
    }
    fs::create_dir_all(CONFIG_DIR)
        .map_err(|error| format!("No se pudo crear la configuración del sistema: {error}"))?;

    let directory = Path::new(CONFIG_DIR);
    assign_teacher_group(directory)?;
    set_mode(directory, 0o750)?;

    let temporary = format!("{CONFIG_FILE}.tmp-{}", std::process::id());
    let path = Path::new(&temporary);
    let mut options = OpenOptions::new();
    options.write(true).create_new(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.mode(0o640);
    }
    let result = (|| {
        let mut file = options
            .open(path)
            .map_err(|error| format!("No se pudo abrir el archivo temporal: {error}"))?;
        assign_teacher_group(path)?;
        set_mode(path, 0o640)?;
        writeln!(file, "{}", encoded.trim())
            .map_err(|error| format!("No se pudo escribir el verificador: {error}"))?;
        file.sync_all()
            .map_err(|error| format!("No se pudo sincronizar el verificador: {error}"))?;
        fs::rename(path, CONFIG_FILE)
            .map_err(|error| format!("No se pudo instalar la configuración docente: {error}"))?;
        Ok(())
    })();
    if result.is_err() {
        let _ = fs::remove_file(path);
    }
    result
}

pub fn clear_verifier() -> Result<(), String> {
    match fs::remove_file(CONFIG_FILE) {
        Ok(()) => Ok(()),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(error) => Err(format!("No se pudo desactivar el modo docente: {error}")),
    }
}

#[cfg(test)]
mod tests {
    use super::{hash_password, verifier_owner_and_modes_are_restricted, verify_encoded};

    #[test]
    fn argon2_verifier_accepts_only_the_configured_password() {
        let encoded = hash_password("frase-docente-de-prueba").unwrap();
        let second_hash = hash_password("frase-docente-de-prueba").unwrap();
        assert!(encoded.starts_with("$argon2id$"));
        assert_ne!(
            encoded, second_hash,
            "cada configuración debe usar una sal aleatoria"
        );
        assert!(verify_encoded("frase-docente-de-prueba", &encoded));
        assert!(!verify_encoded("otra-frase", &encoded));
    }

    #[test]
    fn verifier_file_requires_root_owned_private_directory_and_teacher_group() {
        let valid = verifier_owner_and_modes_are_restricted(0, 0, 990, 990, 0o100640, 0o040750);
        assert!(valid);
        assert!(!verifier_owner_and_modes_are_restricted(
            0, 0, 990, 990, 0o100644, 0o040750,
        ));
        assert!(!verifier_owner_and_modes_are_restricted(
            0, 0, 990, 990, 0o100640, 0o040755,
        ));
        assert!(!verifier_owner_and_modes_are_restricted(
            1000, 0, 990, 990, 0o100640, 0o040750,
        ));
        assert!(!verifier_owner_and_modes_are_restricted(
            0, 0, 990, 991, 0o100640, 0o040750,
        ));
    }
}
