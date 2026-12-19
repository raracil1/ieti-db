"""Browser UI test: loads app/dist with a mocked Tauri bridge and captures
screenshots of every main view. Usage:

    python3 scripts/ui-test/screenshots.py <dist_dir> <out_dir>
"""
import os
import shutil
import subprocess
import sys
import time
from playwright.sync_api import sync_playwright

DIST = sys.argv[1] if len(sys.argv) > 1 else "app/dist"
OUT = sys.argv[2] if len(sys.argv) > 2 else "docs/screenshots"
ROOT = os.path.dirname(os.path.abspath(__file__))
SITE = "/tmp/ieti-ui-site"

shutil.rmtree(SITE, ignore_errors=True)
shutil.copytree(DIST, SITE)
shutil.copy(os.path.join(ROOT, "mock-tauri.js"), SITE)
idx = open(os.path.join(SITE, "index.html")).read()
idx = idx.replace("<head>", '<head><script src="/mock-tauri.js"></script>', 1)
open(os.path.join(SITE, "index.html"), "w").write(idx)

os.makedirs(OUT, exist_ok=True)
server = subprocess.Popen(
    [sys.executable, "-m", "http.server", "8099", "--bind", "127.0.0.1", "--directory", SITE],
    stdout=subprocess.DEVNULL,
    stderr=subprocess.DEVNULL,
)
time.sleep(1)

try:
    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path="/usr/bin/chromium",
            args=["--no-sandbox", "--disable-gpu", "--force-device-scale-factor=1.5"],
        )
        page = browser.new_page(viewport={"width": 1280, "height": 800}, device_scale_factor=1.5)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)

        page.goto("http://127.0.0.1:8099/")
        page.evaluate("localStorage.setItem('ieti-theme', 'dark')")
        page.reload()
        page.wait_for_selector(".welcome-card")
        page.wait_for_timeout(300)
        page.screenshot(path=f"{OUT}/01-bienvenida.png")

        page.click("text=Base de ejemplo")
        page.wait_for_selector(".grid tbody tr")
        page.wait_for_timeout(400)
        page.screenshot(path=f"{OUT}/02-tabla-cursos.png")
        editable_cell = page.locator(".grid tbody tr").first.locator("td").nth(2)
        editable_cell.dblclick()
        editor = page.locator(".grid tbody .cell-input")
        editor.fill("DAW1-EDIT")
        editor.press("Enter")
        page.wait_for_selector("button:has-text('Deshacer celda')")
        page.click("button:has-text('Deshacer celda')")
        page.wait_for_function("() => document.querySelector('.grid tbody tr')?.textContent.includes('DAW1') && !document.querySelector('.grid tbody tr')?.textContent.includes('DAW1-EDIT')")
        page.click("button:has-text('Importar CSV')")
        page.wait_for_timeout(300)

        page.click(".side-item:has-text('materiales')")
        page.wait_for_selector(".grid tbody tr")
        page.locator(".grid tbody input[type=checkbox]").first.check()
        page.click("button:has-text('Adjuntos')")
        page.wait_for_selector(".modal:has-text('Adjuntos y referencias')")
        page.select_option(".modal select", label="contenido · BLOB")
        page.wait_for_timeout(200)
        page.screenshot(path=f"{OUT}/15-gestor-adjuntos.png")
        page.click(".modal-footer button:has-text('Guardar como')")
        page.wait_for_function("() => window.__ietiMock.calls.some(c => c.cmd === 'export_blob')")
        page.click(".modal-footer button:has-text('Reemplazar con archivo')")
        page.wait_for_function("() => window.__ietiMock.calls.some(c => c.cmd === 'import_blob')")
        page.wait_for_selector(".modal", state="detached")

        page.locator(".grid tbody input[type=checkbox]").first.check()
        page.click("button:has-text('Adjuntos')")
        page.wait_for_selector(".modal:has-text('Adjuntos y referencias')")
        page.select_option(".modal select", label="ruta_local · TEXT")
        page.click(".modal-footer button:has-text('Elegir fichero')")
        page.wait_for_function("() => window.__ietiMock.calls.some(c => c.cmd === 'update_cell' && c.args.column === 'ruta_local')")
        page.wait_for_selector(".modal", state="detached")
        page.locator(".grid tbody input[type=checkbox]").first.check()
        page.click("button:has-text('Adjuntos')")
        page.wait_for_selector(".modal:has-text('Adjuntos y referencias')")
        page.select_option(".modal select", label="ruta_local · TEXT")
        page.wait_for_timeout(150)
        page.screenshot(path=f"{OUT}/16-referencia-fichero.png")
        page.click(".modal-footer button:has-text('Abrir vínculo')")
        page.wait_for_function("() => window.__ietiMock.calls.some(c => c.cmd === 'open_file_reference')")
        page.wait_for_function("() => !document.querySelector('.modal')?.textContent.includes('Procesando…')")
        page.click(".modal-footer button:has-text('Cerrar')")
        page.wait_for_selector(".modal", state="detached")

        page.click(".side-item:has-text('matriculas')")
        page.wait_for_timeout(500)
        page.screenshot(path=f"{OUT}/03-tabla-matriculas.png")

        page.click(".tab:has-text('Estructura')")
        page.wait_for_selector(".mini-table")
        page.wait_for_timeout(300)
        page.screenshot(path=f"{OUT}/04-estructura.png")

        page.click(".side-item:has-text('Consultas SQL')")
        page.click("button:has-text('Ejecutar')")
        page.wait_for_selector(".sql-results tbody tr")
        page.wait_for_timeout(300)
        page.screenshot(path=f"{OUT}/05-editor-sql.png")
        page.click("button:has-text('Constructor visual')")
        page.wait_for_selector(".query-builder")
        builder_selects = page.locator(".query-builder select")
        builder_selects.nth(1).select_option(label="materiales")
        page.wait_for_selector(".query-builder-note:has-text('No se detectó una clave foránea')")
        use_builder_sql = page.locator(".query-builder button:has-text('Usar SQL en el editor')")
        assert use_builder_sql.is_disabled(), "El constructor habilitó un JOIN sin columnas de relación"
        builder_selects.nth(2).select_option(label="id")
        builder_selects.nth(3).select_option(label="id")
        assert not use_builder_sql.is_disabled(), "El constructor no habilitó el JOIN después de seleccionar sus columnas"
        page.click(".query-builder button:has-text('Usar SQL en el editor')")
        assert 'LEFT JOIN "materiales"' in page.locator(".sql-editor").input_value()

        page.click(".sidebar-footer >> text=Nueva tabla")
        page.wait_for_selector(".modal")
        page.wait_for_timeout(300)
        page.screenshot(path=f"{OUT}/06-nueva-tabla.png")
        page.keyboard.press("Escape")

        page.click(".topbar .icon-btn")
        page.wait_for_timeout(400)
        page.screenshot(path=f"{OUT}/07-tema-claro.png")

        page.click(".workspace-tab:has-text('Diagrama')")
        page.wait_for_selector(".erd-card")
        page.wait_for_timeout(400)
        page.screenshot(path=f"{OUT}/08-diagrama-relacional.png")

        source = page.locator(".erd-card[aria-label='Tabla cursos'] button[aria-label='Arrastrar desde cursos']").bounding_box()
        target = page.locator(".erd-card[aria-label='Tabla alumnos'] button[data-relation-target='alumnos']").bounding_box()
        page.mouse.move(source["x"] + source["width"] / 2, source["y"] + source["height"] / 2)
        page.mouse.down()
        page.mouse.move(target["x"] + target["width"] / 2, target["y"] + target["height"] / 2, steps=12)
        page.mouse.up()
        page.wait_for_selector("[role='dialog']:has-text('Crear relación entre tablas')")
        page.wait_for_timeout(250)
        page.screenshot(path=f"{OUT}/11-crear-relacion.png")
        page.click(".modal-footer button.btn-primary:has-text('Crear relación')")
        page.wait_for_timeout(550)

        page.click(".workspace-tab:has-text('Formularios')")
        page.wait_for_selector("text=3. Prueba el formulario")
        page.locator(".structure-scroll select").first.select_option(label="matriculas")
        page.wait_for_timeout(450)
        page.screenshot(path=f"{OUT}/09-formularios.png")

        page.click(".workspace-tab:has-text('Informes')")
        page.wait_for_selector("text=Preparar los datos")
        page.click("button:has-text('Actualizar vista previa')")
        page.wait_for_selector(".ieti-reports-print .report-table")
        page.wait_for_timeout(350)
        page.locator(".reports-view").evaluate("el => { el.scrollTop = 0; }")
        page.wait_for_timeout(150)
        page.screenshot(path=f"{OUT}/10-informes.png")
        page.locator(".ieti-reports-print").scroll_into_view_if_needed()
        page.wait_for_timeout(200)
        page.screenshot(path=f"{OUT}/12-informe-vista-previa.png")

        page.select_option("#report-table", label="matriculas")
        page.wait_for_function("() => document.querySelector('#report-group-column option[value=curso_id]') !== null")
        page.select_option("#report-group-column", value="curso_id")
        page.select_option("#report-aggregate-function", value="count")
        page.click("button:has-text('Actualizar vista previa')")
        page.wait_for_function("() => document.querySelector('.report-meta-line')?.textContent.includes('grupos')")
        page.wait_for_timeout(200)
        actual_headers = page.locator(".ieti-reports-print .report-table thead").inner_text().strip()
        assert actual_headers.split() == ["Grupo", "Resultado"], f"Cabeceras agregadas inesperadas: {actual_headers!r}"
        page.locator(".ieti-reports-print").scroll_into_view_if_needed()
        page.screenshot(path=f"{OUT}/13-informe-agrupado.png")

        page.click(".workspace-tab:has-text('Aprender')")
        page.wait_for_selector(".learning-card")
        page.wait_for_selector(".learning-tools [role='status']:has-text('Modo docente bloqueado')")
        assert page.locator(".learning-tools button:has-text('Modo docente')").count() == 0, "El acceso docente aparece habilitado sin configuración"
        page.evaluate("window.__ietiMock.setTeacherConfigured(true)")
        page.click(".workspace-tab:has-text('Diagrama')")
        page.click(".workspace-tab:has-text('Aprender')")
        page.wait_for_selector("button:has-text('Acceso docente')")
        page.click("button:has-text('Acceso docente')")
        page.wait_for_selector("input[aria-label='Contraseña docente']")
        teacher_password = page.locator("input[aria-label='Contraseña docente']")
        teacher_password.fill("incorrecta")
        page.click("button:has-text('Desbloquear')")
        page.wait_for_selector("[role='alert']:has-text('Contraseña docente incorrecta')")
        teacher_password.fill("Docente-2026-seguro")
        page.click("button:has-text('Desbloquear')")
        page.wait_for_selector(".teacher-mode")
        assert page.evaluate("window.__ietiMock.isTeacherUnlocked()") is True
        page.click("button:has-text('Volver a Aprender')")
        page.wait_for_selector("button:has-text('Acceso docente')")
        page.wait_for_function("() => window.__ietiMock.isTeacherUnlocked() === false")
        assert page.evaluate("window.__ietiMock.isTeacherUnlocked()") is False
        first_lesson = page.locator(".learning-card").first
        first_lesson.locator("input[value='record']").check()
        first_lesson.locator("button:has-text('Comprobar respuesta')").click()
        page.wait_for_selector(".learning-card.done")
        page.click(".workspace-tab:has-text('Diagrama')")
        page.click(".workspace-tab:has-text('Aprender')")
        page.wait_for_function("() => document.querySelector('.learning-progress-count')?.textContent.includes('1 de 7')")
        page.wait_for_timeout(250)
        page.screenshot(path=f"{OUT}/14-ruta-aprendizaje.png")
        csv_lesson = page.locator(".learning-card").nth(5)
        csv_lesson.locator("button:has-text('Abrir una tabla para importar CSV')").click()
        page.wait_for_selector(".grid tbody tr")
        page.wait_for_selector("button:has-text('Importar CSV')")

        page.click(".workspace-tab:has-text('Aprender')")
        page.wait_for_selector("button:has-text('Iniciar práctica aislada')")
        page.click("button:has-text('Iniciar práctica aislada')")
        page.wait_for_selector("textarea[aria-label='Consulta SQL de la práctica']")
        practice_sql = page.locator("textarea[aria-label='Consulta SQL de la práctica']")
        practice_sql.fill("SELECT nombre, nota FROM alumnos WHERE ciclo = 'SMX' AND nota >= 8 ORDER BY nota DESC;")
        page.click("button:has-text('Ejecutar y comprobar')")
        page.wait_for_selector(".practice-criterion.fail")
        page.click("button:has-text('Reiniciar práctica')")
        page.wait_for_function("() => window.__ietiMock.calls.some(c => c.cmd === 'reset_practice')")
        page.wait_for_function("() => { const button = [...document.querySelectorAll('button')].find(item => item.textContent.includes('Ejecutar y comprobar')); return button && !button.disabled; }")
        practice_sql.fill("SELECT nombre, nota FROM alumnos WHERE ciclo = 'SMX' AND nota >= 8 ORDER BY nota ASC;")
        page.click("button:has-text('Ejecutar y comprobar')")
        page.wait_for_selector(".learning-feedback.correct:has-text('¡Objetivo superado!')")
        page.wait_for_timeout(3200)
        page.locator(".practice-result").scroll_into_view_if_needed()
        page.wait_for_timeout(200)
        page.screenshot(path=f"{OUT}/17-practica-evaluable.png")
        page.click("button:has-text('Exportar evidencia')")
        page.wait_for_function("() => window.__ietiMock.calls.some(c => c.cmd === 'save_learning_file' && c.args.contents.includes('ieti-db-evidence'))")
        evidence_json = page.evaluate("() => JSON.parse(window.__ietiMock.calls.find(c => c.cmd === 'save_learning_file' && c.args.contents.includes('ieti-db-evidence')).args.contents)")
        assert evidence_json["practiceCompleted"] is True and "name" not in evidence_json and "sql" not in evidence_json
        page.click("button:has-text('Terminar práctica')")
        page.wait_for_selector("button:has-text('Iniciar práctica aislada')")
        page.click("button:has-text('Acceso docente')")
        page.wait_for_selector("input[aria-label='Contraseña docente']")
        page.locator("input[aria-label='Contraseña docente']").fill("Docente-2026-seguro")
        page.click("button:has-text('Desbloquear')")
        page.wait_for_selector(".teacher-mode")
        page.locator(".teacher-field input").nth(0).fill("Consultas del aula")
        page.locator(".teacher-field input").nth(1).fill("Filtrar y ordenar datos")
        page.locator(".teacher-field textarea").nth(0).fill("Consulta alumnado ficticio y compara el resultado.")
        page.locator(".teacher-field textarea").nth(1).fill("Columnas correctas; filtro y orden ascendente.")
        page.click("button:has-text('Guardar actividad')")
        page.wait_for_function("() => window.__ietiMock.calls.some(c => c.cmd === 'set_metadata' && c.args.key === 'teacher.activities.v1')")
        page.wait_for_selector(".teacher-activity:has-text('Consultas del aula')")
        page.click("button:has-text('Exportar ficha JSON')")
        page.wait_for_function("() => window.__ietiMock.calls.some(c => c.cmd === 'save_learning_file' && c.args.contents.includes('ieti-db-activity'))")
        page.click("button:has-text('Importar JSON')")
        page.wait_for_selector(".teacher-activity:has-text('Actividad importada')")
        page.wait_for_timeout(3800)
        page.screenshot(path=f"{OUT}/18-modo-docente.png")
        page.click("button:has-text('Volver a Aprender')")
        page.wait_for_selector(".learning-assignment:has-text('Actividad asignada: Actividad importada')")

        browser.close()
        print("ERRORES DE PÁGINA:", errors if errors else "ninguno")
finally:
    server.terminate()
