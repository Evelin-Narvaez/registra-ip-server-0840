const express = require("express");
const cors = require("cors");
const multer = require("multer");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 4000;

// ==========================================
// RUTAS DE ALMACENAMIENTO
// ==========================================

const carpetaObras = path.join(__dirname, "data", "obras");
const carpetaUploads = path.join(__dirname, "uploads");
const carpetaCasos = path.join(__dirname, "data", "casos");
const carpetaNotificaciones = path.join(__dirname, "data", "notificaciones");
const carpetaUsuarios = path.join(__dirname, "data", "usuarios");

// Crear carpetas si no existen
fs.mkdirSync(carpetaObras, { recursive: true });
fs.mkdirSync(carpetaUploads, { recursive: true });
fs.mkdirSync(carpetaCasos, { recursive: true });
fs.mkdirSync(carpetaNotificaciones, { recursive: true });
fs.mkdirSync(carpetaUsuarios, { recursive: true });

function leerJSON(ruta, defecto = []) {
  try { return fs.existsSync(ruta) ? JSON.parse(fs.readFileSync(ruta, "utf8")) : defecto; }
  catch { return defecto; }
}

function crearNotificacion(correo, mensaje, tipo, folioCaso = null) {
  if (!correo) return;
  const lista = leerJSON(path.join(carpetaNotificaciones, `${encodeURIComponent(correo.toLowerCase())}.json`), []);
  const duplicada = lista.some(n => n.tipo === tipo && n.folioCaso === folioCaso &&
    n.mensaje === mensaje && Date.now() - new Date(n.fecha).getTime() < 10 * 60 * 1000);
  if (duplicada) return;
  lista.unshift({ id: `NOT-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, correoUsuario: correo.toLowerCase(), mensaje, tipo, folioCaso, fecha: new Date().toISOString(), leida: false });
  fs.writeFileSync(path.join(carpetaNotificaciones, `${encodeURIComponent(correo.toLowerCase())}.json`), JSON.stringify(lista, null, 2), "utf8");
}

function obtenerObra(folio) {
  const ruta = path.join(carpetaObras, `${folio}.json`);
  return fs.existsSync(ruta) ? leerJSON(ruta, null) : null;
}

// ==========================================
// CONFIGURACIÃƒâ€œN GENERAL
// ==========================================

app.use(cors());
app.use(express.json());
// Permitir que el frontend visualice los archivos de las obras
app.use("/uploads", express.static(carpetaUploads));

// ==========================================
// CONFIGURACIÃƒâ€œN DE MULTER
// ==========================================

const almacenamiento = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, carpetaUploads);
  },

  filename: (req, file, cb) => {
    const extension = path.extname(file.originalname);

    const nombreArchivo = `${Date.now()}-${Math.round(
      Math.random() * 1e9
    )}${extension}`;

    cb(null, nombreArchivo);
  }
});

const upload = multer({
  storage: almacenamiento,
  limits: {
    fileSize: 20 * 1024 * 1024
  }
});

// ==========================================
// RUTA PRINCIPAL
// ==========================================

app.get("/", (req, res) => {
  res.json({
    mensaje: "Servidor REGISTRA-IP funcionando correctamente",
    puerto: PORT
  });
});


// ==========================================
// COMPARACIÃƒâ€œN DE SIMILITUD ENTRE OBRAS
// ==========================================

// SimulaciÃƒÂ³n educativa de similitud textual.
// No es un algoritmo profesional para detectar plagio.
function compararTextos(a, b) {
  // Convertir los textos a minÃƒÂºsculas y extraer palabras
  const palabrasA = String(a || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .match(/[a-z0-9]+/g) || [];

  const palabrasB = String(b || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .match(/[a-z0-9]+/g) || [];

  // Eliminar palabras duplicadas
  const conjuntoA = new Set(palabrasA);
  const conjuntoB = new Set(palabrasB);

  // Evitar divisiÃƒÂ³n entre cero
  const totalPalabras = new Set([
    ...conjuntoA,
    ...conjuntoB
  ]).size;

  if (totalPalabras === 0) {
    return 0;
  }

  // Contar palabras que aparecen en ambos textos
  const palabrasComunes = [...conjuntoA].filter(
    (palabra) => conjuntoB.has(palabra)
  ).length;

  // Calcular porcentaje de similitud
  return Math.round(
    (palabrasComunes / totalPalabras) * 100
  );
}


 // ==========================================
 // OBTENER LAS 3 OBRAS MÃƒS SIMILARES
 // ==========================================

app.get("/obras/:folio/similares", (req, res) => {
  try {
    const { folio } = req.params;

    // Buscar la obra original
    const rutaOriginal = path.join(
      carpetaObras,
      `${folio}.json`
    );

    if (!fs.existsSync(rutaOriginal)) {
      return res.status(404).json({
        mensaje: "No se encontrÃƒÂ³ la obra solicitada"
      });
    }

    const obraOriginal = JSON.parse(
      fs.readFileSync(rutaOriginal, "utf8")
    );

    // Obtener las demÃƒÂ¡s obras registradas
    const archivos = fs.readdirSync(carpetaObras);

    const obrasSimilares = archivos
      .filter((archivo) => archivo.endsWith(".json"))
      .filter((archivo) => archivo !== `${folio}.json`)
      .map((archivo) => {
        const obra = JSON.parse(
          fs.readFileSync(
            path.join(carpetaObras, archivo),
            "utf8"
          )
        );

        // Comparar tÃƒtulo y descripciÃƒÂ³n de ambas obras
        const textoOriginal =
          `${obraOriginal.titulo} ${obraOriginal.descripcion}`;

        const textoComparado =
          `${obra.titulo} ${obra.descripcion}`;

        const similitud = compararTextos(
          textoOriginal,
          textoComparado
        );

       if (similitud > 70) {
  const mensaje = `Se detectÃ³ una coincidencia del ${similitud}% entre ${obraOriginal.folio} y ${obra.folio}.`;

  crearNotificacion(
    obraOriginal.correoPropietario,
    mensaje,
    "coincidencia"
  );

  crearNotificacion(
    obra.correoPropietario,
    mensaje,
    "coincidencia"
  );
}

        return {
          ...obra,
          similitud
        };
      })
      .sort((a, b) => b.similitud - a.similitud)
      .slice(0, 3);

    res.json({
      obraOriginal,
      totalComparaciones: obrasSimilares.length,
      similares: obrasSimilares
    });

  } catch (error) {
    res.status(500).json({
      mensaje: "Error al comparar las obras",
      error: error.message
    });
  }
});


// ==========================================
// OBTENER TODAS LAS OBRAS
// ==========================================

app.get("/obras", (req, res) => {
  try {
    const archivos = fs.readdirSync(carpetaObras);

    const obras = archivos
      .filter((archivo) => archivo.endsWith(".json"))
      .map((archivo) => {
        const contenido = fs.readFileSync(
          path.join(carpetaObras, archivo),
          "utf8"
        );

        return JSON.parse(contenido);
      });

    res.json(obras);

  } catch (error) {
    res.status(500).json({
      mensaje: "Error al consultar las obras",
      error: error.message
    });
  }
});

// ==========================================
// REGISTRAR UNA OBRA
// ==========================================

app.post("/obras", upload.single("archivo"), (req, res) => {
  try {
    const {
      folio,
      titulo,
      categoria,
      descripcion,
      autor
    } = req.body;

    // Validar que se haya recibido un archivo
    if (!req.file) {
      return res.status(400).json({
        mensaje: "Debes adjuntar un archivo de la obra"
      });
    }

    // Validar los datos obligatorios
    if (!folio || !titulo || !categoria || !autor) {
      fs.unlinkSync(req.file.path);

      return res.status(400).json({
        mensaje: "Faltan datos obligatorios de la obra"
      });
    }

    // Validar el formato del folio
    if (!/^OBRA-0840-\d{3}$/.test(folio)) {
      fs.unlinkSync(req.file.path);

      return res.status(400).json({
        mensaje: "El formato del folio no es vÃƒÂ¡lido"
      });
    }

    // Obtener la ruta del archivo JSON
    const rutaJSON = path.join(
      carpetaObras,
      `${folio}.json`
    );

    // Evitar folios duplicados
    if (fs.existsSync(rutaJSON)) {
      fs.unlinkSync(req.file.path);

      return res.status(409).json({
        mensaje: "El folio ya estÃƒÂ¡ registrado"
      });
    }

    // Nombre original del archivo
    const nombreOriginal = Buffer
      .from(req.file.originalname, "latin1")
      .toString("utf8");

    // Construir el objeto de la obra
    const obra = {
      folio,
      titulo,
      categoria,
      descripcion: descripcion || "",
      autor,
      idPropietario: req.body.idPropietario || req.body.correoPropietario || req.body.correo || null,
      correoPropietario: (req.body.correoPropietario || req.body.correo || "").toLowerCase(),
      archivo: req.file.filename,
      archivoOriginal: nombreOriginal,
      fechaRegistro: new Date().toISOString()
    };

    // Guardar los metadatos en formato JSON UTF-8
    fs.writeFileSync(
      rutaJSON,
      JSON.stringify(obra, null, 2),
      "utf8"
    );

    // Responder al frontend
    res.status(201).json({
      mensaje: "Obra registrada correctamente",
      obra
    });

  } catch (error) {
    res.status(500).json({
      mensaje: "Error al registrar la obra",
      error: error.message
    });
  }
});


// ==========================================
// PRACTICA 7 - GESTION DE CASOS DE PLAGIO
// ==========================================

// Obtener todos los casos
app.get("/casos", (req, res) => {
  try {
    const archivos = fs.readdirSync(carpetaCasos)
      .filter(archivo => archivo.endsWith(".json"));

    const casos = archivos.map(archivo => {
      const ruta = path.join(carpetaCasos, archivo);
      return JSON.parse(fs.readFileSync(ruta, "utf8"));
    });

    res.json(casos);
  } catch (error) {
    res.status(500).json({ mensaje: "Error al consultar los casos." });
  }
});

// Registrar un nuevo caso
app.post("/casos", (req, res) => {
  try {
    const {
      folioObraOriginal,
      folioObraSospechosa,
      porcentajeSimilitud
    } = req.body;

    if (!folioObraOriginal || !folioObraSospechosa ||
        porcentajeSimilitud === undefined) {
      return res.status(400).json({
        mensaje: "Faltan datos para registrar el caso."
      });
    }

    if (folioObraOriginal === folioObraSospechosa) {
      return res.status(400).json({
        mensaje: "Las obras deben ser diferentes."
      });
    }

    const porcentaje = Number(porcentajeSimilitud);

    if (!Number.isFinite(porcentaje) || porcentaje < 0 || porcentaje > 100) {
      return res.status(400).json({
        mensaje: "El porcentaje debe estar entre 0 y 100."
      });
    }

    // Verificar que las dos obras existan
    const rutaOriginal = path.join(carpetaObras, `${folioObraOriginal}.json`);
    const rutaSospechosa = path.join(carpetaObras, `${folioObraSospechosa}.json`);

    if (!fs.existsSync(rutaOriginal) || !fs.existsSync(rutaSospechosa)) {
      return res.status(404).json({
        mensaje: "No se encontraron las obras indicadas."
      });
    }

    // Generar folio consecutivo CASO-0840-###
    const archivos = fs.readdirSync(carpetaCasos)
      .filter(archivo => /^CASO-0840-\d{3}\.json$/.test(archivo));

    const numeros = archivos.map(archivo =>
      Number(archivo.match(/(\d{3})\.json$/)[1])
    );

    const siguienteNumero = Math.max(0, ...numeros) + 1;

    if (siguienteNumero > 999) {
      return res.status(400).json({
        mensaje: "Se alcanzÃƒÂ³ el lÃƒmite de folios disponibles."
      });
    }

    const folio = `CASO-0840-${String(siguienteNumero).padStart(3, "0")}`;
    const fechaActual = new Date().toISOString();

    const nuevoCaso = {
      folio,
      folioObraOriginal,
      folioObraSospechosa,
      porcentajeSimilitud: porcentaje,
      estado: "Reportado",
      fechaReporte: fechaActual,
      fechaCambioEstado: fechaActual,
      correoReportante: (req.body.correoUsuario || "").toLowerCase()
    };

    const rutaCaso = path.join(carpetaCasos, `${folio}.json`);

    fs.writeFileSync(rutaCaso, JSON.stringify(nuevoCaso, null, 2));

    const obraOriginal = obtenerObra(folioObraOriginal);
    const obraSospechosa = obtenerObra(folioObraSospechosa);
    if (porcentaje > 70) {
      const mensajeCoincidencia = `Se registrÃ³ el caso ${folio} por una coincidencia del ${porcentaje}%.`;
      [obraOriginal?.correoPropietario, obraSospechosa?.correoPropietario, nuevoCaso.correoReportante]
        .filter(Boolean).forEach(correo => crearNotificacion(correo, mensajeCoincidencia, "caso", folio));
    }

    res.status(201).json({
      mensaje: "Caso registrado correctamente.",
      caso: nuevoCaso
    });

  } catch (error) {
    res.status(500).json({
      mensaje: "Error al registrar el caso."
    });
  }
});

// Actualizar el estado de un caso
app.patch("/casos/:folio/estado", (req, res) => {
  try {
    const rol = req.headers["x-rol"];
    if (!["Moderador", "Administrador"].includes(rol)) {
      return res.status(403).json({ mensaje: "Permiso denegado. Solo Moderadores y Administradores pueden cambiar el estado de los casos." });
    }

    const { folio } = req.params;
    const { estado } = req.body;
    const rutaCaso = path.join(carpetaCasos, `${folio}.json`);
    if (!/^CASO-0840-\d{3}$/.test(folio)) return res.status(400).json({ mensaje: "Folio de caso invÃ¡lido." });
    if (!fs.existsSync(rutaCaso)) return res.status(404).json({ mensaje: "Caso no encontrado." });

    const caso = JSON.parse(fs.readFileSync(rutaCaso, "utf8"));
    const transiciones = { "Reportado": "En revisiÃ³n", "En revisiÃ³n": "Resuelto" };
    if (transiciones[caso.estado] !== estado) {
      return res.status(400).json({ mensaje: "TransiciÃ³n no permitida. Debe seguirse el orden Reportado â†’ En revisiÃ³n â†’ Resuelto." });
    }

    caso.estado = estado;
    caso.fechaCambioEstado = new Date().toISOString();
    fs.writeFileSync(rutaCaso, JSON.stringify(caso, null, 2), "utf8");

    const obraOriginal = obtenerObra(caso.folioObraOriginal);
    const obraSospechosa = obtenerObra(caso.folioObraSospechosa);
    const mensaje = `El caso ${folio} cambiÃ³ al estado: ${estado}.`;
    [obraOriginal?.correoPropietario, obraSospechosa?.correoPropietario, caso.correoReportante]
      .filter(Boolean).forEach(correo => crearNotificacion(correo, mensaje, "cambio_estado", folio));

    res.json({ mensaje: "Estado actualizado correctamente.", caso });
  } catch (error) {
    res.status(500).json({ mensaje: "Error al actualizar el estado del caso.", error: error.message });
  }
});

// Centro de notificaciones: GET /notificaciones?correo=usuario@correo.com
app.get("/notificaciones", (req, res) => {
  const correo = String(req.query.correo || "").trim().toLowerCase();
  if (!correo) return res.status(400).json({ mensaje: "Debes indicar el correo del usuario." });
  const lista = leerJSON(path.join(carpetaNotificaciones, `${encodeURIComponent(correo)}.json`), []);
  res.json(lista);
});

// Marcar notificaciÃ³n como leÃ­da
app.patch("/notificaciones/:id/leida", (req, res) => {
  const correo = String(req.body.correo || "").trim().toLowerCase();
  if (!correo) return res.status(400).json({ mensaje: "Debes indicar el correo del usuario." });
  const ruta = path.join(carpetaNotificaciones, `${encodeURIComponent(correo)}.json`);
  const lista = leerJSON(ruta, []);
  const notificacion = lista.find(n => n.id === req.params.id);
  if (!notificacion) return res.status(404).json({ mensaje: "NotificaciÃ³n no encontrada." });
  notificacion.leida = true;
  fs.writeFileSync(ruta, JSON.stringify(lista, null, 2), "utf8");
  res.json({ mensaje: "NotificaciÃ³n marcada como leÃ­da.", notificacion });
});

// Registro/listado de usuarios de prueba y asignaciÃ³n de roles
app.get("/usuarios", (req, res) => {
  const rol = req.headers["x-rol"];
  if (rol !== "Administrador") return res.status(403).json({ mensaje: "Solo el Administrador puede gestionar usuarios." });
  const usuarios = leerJSON(path.join(carpetaUsuarios, "usuarios.json"), []);
  res.json(usuarios);
});

app.post("/usuarios", (req, res) => {
  const rolSolicitante = req.headers["x-rol"];
  const { nombre, correo, rol } = req.body;
  if (rolSolicitante !== "Administrador") return res.status(403).json({ mensaje: "Solo el Administrador puede asignar roles." });
  if (!nombre || !correo || !["Creador", "Moderador", "Administrador"].includes(rol)) {
    return res.status(400).json({ mensaje: "Nombre, correo y rol vÃ¡lido son obligatorios." });
  }
  const ruta = path.join(carpetaUsuarios, "usuarios.json");
  const usuarios = leerJSON(ruta, []);
  const correoNormalizado = correo.trim().toLowerCase();
  const existente = usuarios.find(u => u.correo === correoNormalizado);
  if (existente) existente.rol = rol;
  else usuarios.push({ id: `USR-${Date.now()}`, nombre: nombre.trim(), correo: correoNormalizado, rol });
  fs.writeFileSync(ruta, JSON.stringify(usuarios, null, 2), "utf8");
  res.status(existente ? 200 : 201).json({ mensaje: "Usuario guardado correctamente.", usuarios });
});

// ==========================================
// INICIAR SERVIDOR
// ==========================================

app.listen(PORT, () => {
  console.log(
    `Servidor REGISTRA-IP activo en http://localhost:${PORT}`
  );
});

