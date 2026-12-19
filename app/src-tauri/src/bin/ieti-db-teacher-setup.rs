use std::env;
use std::process::Command;

fn main() {
    if !is_root() {
        eprintln!("Ejecuta este configurador con sudo: sudo ieti-db-teacher-setup");
        std::process::exit(1);
    }

    println!("Configuración opcional del modo docente de Ieti-db.");
    println!("Deja la contraseña vacía para mantenerlo bloqueado.");
    let password = match rpassword::prompt_password("Contraseña docente (mínimo 12 caracteres): ")
    {
        Ok(value) => value,
        Err(error) => {
            eprintln!("No se pudo leer la contraseña: {error}");
            std::process::exit(1);
        }
    };

    if password.is_empty() {
        if let Err(error) = ieti_db_lib::teacher_auth::clear_verifier() {
            eprintln!("{error}");
            std::process::exit(1);
        }
        println!("Modo docente bloqueado. No se ha guardado ninguna contraseña.");
        return;
    }

    if password.chars().count() < 12 {
        eprintln!(
            "La contraseña debe tener al menos 12 caracteres. No se ha cambiado la configuración."
        );
        std::process::exit(1);
    }
    let confirmation = match rpassword::prompt_password("Repite la contraseña docente: ") {
        Ok(value) => value,
        Err(error) => {
            eprintln!("No se pudo leer la confirmación: {error}");
            std::process::exit(1);
        }
    };
    if password != confirmation {
        eprintln!("Las contraseñas no coinciden. No se ha cambiado la configuración.");
        std::process::exit(1);
    }

    let teacher_user = match sudo_user() {
        Ok(user) => user,
        Err(error) => {
            eprintln!("{error}");
            std::process::exit(1);
        }
    };
    if let Err(error) = set_teacher_group_membership(&teacher_user) {
        eprintln!("{error}");
        std::process::exit(1);
    }

    let encoded = match ieti_db_lib::teacher_auth::hash_password(&password) {
        Ok(value) => value,
        Err(error) => {
            eprintln!("{error}");
            std::process::exit(1);
        }
    };
    if let Err(error) = ieti_db_lib::teacher_auth::save_verifier(&encoded) {
        eprintln!("{error}");
        std::process::exit(1);
    }
    println!("Acceso docente configurado para la cuenta «{teacher_user}».");
    println!("Cierra la sesión de escritorio y vuelve a entrar para activar el grupo docente.");
    println!("La contraseña no se guarda en texto plano; el verificador solo es legible por root y ese grupo.");
}

fn sudo_user() -> Result<String, String> {
    env::var("SUDO_USER")
        .ok()
        .filter(|user| !user.trim().is_empty() && user != "root")
        .ok_or_else(|| {
            "No se identificó la cuenta que solicita la configuración. Ejecuta sudo ieti-db-teacher-setup desde la sesión del profesor, no desde una shell root.".into()
        })
}

fn set_teacher_group_membership(user: &str) -> Result<(), String> {
    let group = ieti_db_lib::teacher_auth::TEACHER_GROUP;
    let group_check = Command::new("getent")
        .args(["group", group])
        .output()
        .map_err(|error| format!("No se pudo comprobar el grupo {group}: {error}"))?;
    if !group_check.status.success() {
        let created = Command::new("groupadd")
            .args(["--system", group])
            .status()
            .map_err(|error| format!("No se pudo crear el grupo docente: {error}"))?;
        if !created.success() {
            return Err("No se pudo crear el grupo del profesor".into());
        }
    }

    let updated = Command::new("gpasswd")
        .arg(format!("--members={user}"))
        .arg(group)
        .status()
        .map_err(|error| format!("No se pudo asignar la cuenta docente al grupo: {error}"))?;
    if updated.success() {
        Ok(())
    } else {
        Err(format!(
            "No se pudo dejar la cuenta «{user}» como única miembro suplementaria del grupo {group}"
        ))
    }
}

fn is_root() -> bool {
    Command::new("id")
        .arg("-u")
        .output()
        .ok()
        .filter(|output| output.status.success())
        .and_then(|output| String::from_utf8(output.stdout).ok())
        .is_some_and(|uid| uid.trim() == "0")
}
