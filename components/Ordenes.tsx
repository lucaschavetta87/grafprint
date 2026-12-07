"use client";

import React, { useState, useEffect, useMemo } from "react";
import { supabase } from "../app/supabase";
import { useTema } from "./ui/TemaGlobal";
import { useToast } from "./ui/Avisos";

export interface OrdenTrabajo {
  id: number;
  numero_orden?: string;
  fecha?: string | null;
  cliente_nombre?: string | null;
  cliente_telefono?: string | null;
  tipo_trabajo?: string | null;
  descripcion?: string | null;
  dtf_cantidad?: number | string | null;
  dtf_talle?: string | null;
  dtf_color?: string | null;
  fecha_entrega?: string | null;
  hora_entrega?: string | null;
  total?: number | string | null;
  sena?: number | string | null;
  resto?: number | string | null;
  estado?: string | null;
  archivo_url?: string | null;
  archivo_nombre?: string | null;
  archivo_tipo?: string | null;
  sucursal_origen_id?: number | null;
  sucursal_produccion_id?: number | null;
  sucursal_retiro_id?: number | null;
  [key: string]: any;
}

interface OrdenesProps {
  ordenes: OrdenTrabajo[];
  setOrdenes: React.Dispatch<React.SetStateAction<any[]>>;
  darkMode: boolean;
  onRecargar?: () => Promise<void> | void;
}

const TIPOS_TRABAJO = [
  "IMPRESIONES",
  "FOTOCOPIAS",
  "BANNERS",
  "DTF",
  "CALCOS",
  "PLOTTERS",
] as const;

const ESTADOS_ORDEN = [
  "Pendiente",
  "En producción",
  "Listo para retirar",
  "Entregado",
  "Cancelado",
];

function formatearMoneda(valor: number | string | null | undefined): string {
  const num = Number(valor) || 0;
  return num.toLocaleString("es-AR", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

function formatearNumeroOrden(id: number): string {
  return String(id).padStart(8, "0");
}

function limpiarTelefonoWhatsApp(tel: string): string {
  const soloDigitos = tel.replace(/\D/g, "");
  if (!soloDigitos) return "";
  if (soloDigitos.startsWith("54")) return soloDigitos;
  if (soloDigitos.startsWith("0")) return `549${soloDigitos.slice(1)}`;
  return `549${soloDigitos}`;
}

function esImagenPrevisualizable(nombre?: string | null, tipo?: string | null): boolean {
  const n = (nombre || "").toLowerCase();
  const t = (tipo || "").toLowerCase();
  if (t.startsWith("image/")) return true;
  return /\.(png|jpg|jpeg|webp|gif|svg|bmp)$/i.test(n);
}

function esPDF(nombre?: string | null, tipo?: string | null): boolean {
  const n = (nombre || "").toLowerCase();
  const t = (tipo || "").toLowerCase();
  return t === "application/pdf" || n.endsWith(".pdf");
}

export default function Ordenes({
  ordenes,
  setOrdenes,
  onRecargar,
}: OrdenesProps) {
  const { theme, esMovil } = useTema();
  const toast = useToast();

  // Fecha actual automática
  const hoyISO = useMemo(() => {
    const d = new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  }, []);

  // Estados del formulario de nueva orden
  const [fecha, setFecha] = useState<string>(hoyISO);
  const [nombre, setNombre] = useState<string>("");
  const [telefono, setTelefono] = useState<string>("");
  const [tipoTrabajo, setTipoTrabajo] = useState<string>("IMPRESIONES");
  const [descripcion, setDescripcion] = useState<string>("");

  // Sucursales y circuito logístico (Ingresó / Se realiza / Se retira)
  const [sucursales, setSucursales] = useState<{ id: number; nombre: string; direccion?: string }[]>([]);
  const [sucursalOrigenId, setSucursalOrigenId] = useState<string>("");
  const [sucursalProduccionId, setSucursalProduccionId] = useState<string>("");
  const [sucursalRetiroId, setSucursalRetiroId] = useState<string>("");
  const [filtroSucursal, setFiltroSucursal] = useState<string>("TODAS");

  // Campos específicos DTF Remera
  const [dtfCantidad, setDtfCantidad] = useState<string>("1");
  const [dtfTalle, setDtfTalle] = useState<string>("");
  const [dtfColor, setDtfColor] = useState<string>("");

  // Archivo / Proyecto vectorial o imagen sin pérdida de calidad
  const [archivoSeleccionado, setArchivoSeleccionado] = useState<File | null>(null);
  const [archivoPreviewUrl, setArchivoPreviewUrl] = useState<string | null>(null);
  const [nombreArchivo, setNombreArchivo] = useState<string>("");

  // Entrega y montos
  const [fechaEntrega, setFechaEntrega] = useState<string>("");
  const [horaEntrega, setHoraEntrega] = useState<string>("");
  const [totalInput, setTotalInput] = useState<string>("");
  const [senaInput, setSenaInput] = useState<string>("");

  // Control de vista / modal / impresión / listado / borrado / edición
  const [guardando, setGuardando] = useState<boolean>(false);
  const [eliminandoId, setEliminandoId] = useState<number | null>(null);
  const [ordenActivaImpresion, setOrdenActivaImpresion] =
    useState<OrdenTrabajo | null>(null);
  const [ordenModal, setOrdenModal] = useState<OrdenTrabajo | null>(null);
  const [busqueda, setBusqueda] = useState<string>("");
  const [filtroEstado, setFiltroEstado] = useState<string>("TODOS");

  // Estados para edición dentro del modal
  const [editandoModal, setEditandoModal] = useState<boolean>(false);
  const [guardandoEdicion, setGuardandoEdicion] = useState<boolean>(false);
  const [editFecha, setEditFecha] = useState<string>("");
  const [editNombre, setEditNombre] = useState<string>("");
  const [editTelefono, setEditTelefono] = useState<string>("");
  const [editTipoTrabajo, setEditTipoTrabajo] = useState<string>("IMPRESIONES");
  const [editDescripcion, setEditDescripcion] = useState<string>("");
  const [editDtfCantidad, setEditDtfCantidad] = useState<string>("1");
  const [editDtfTalle, setEditDtfTalle] = useState<string>("");
  const [editDtfColor, setEditDtfColor] = useState<string>("");
  const [editFechaEntrega, setEditFechaEntrega] = useState<string>("");
  const [editHoraEntrega, setEditHoraEntrega] = useState<string>("");
  const [editTotalInput, setEditTotalInput] = useState<string>("");
  const [editSenaInput, setEditSenaInput] = useState<string>("");
  const [editEstado, setEditEstado] = useState<string>("Pendiente");
  const [editSucursalOrigenId, setEditSucursalOrigenId] = useState<string>("");
  const [editSucursalProduccionId, setEditSucursalProduccionId] = useState<string>("");
  const [editSucursalRetiroId, setEditSucursalRetiroId] = useState<string>("");
  const [editArchivoSeleccionado, setEditArchivoSeleccionado] = useState<File | null>(null);
  const [editArchivoNombre, setEditArchivoNombre] = useState<string>("");

  // Cargar sucursales activas
  useEffect(() => {
    const cargarSucursales = async () => {
      const { data } = await supabase
        .from("sucursales")
        .select("id, nombre, direccion")
        .eq("activa", true)
        .order("id", { ascending: true });

      if (data && data.length > 0) {
        setSucursales(data);
        const defaultId = String(data[0].id);
        setSucursalOrigenId((prev) => prev || defaultId);
        setSucursalProduccionId((prev) => prev || defaultId);
        setSucursalRetiroId((prev) => prev || defaultId);
      }
    };
    cargarSucursales();
  }, []);

  const obtenerNombreSucursal = (id?: number | string | null) => {
    if (!id) return "Sin asignar";
    const encontrada = sucursales.find((s) => Number(s.id) === Number(id));
    return encontrada ? encontrada.nombre : `Sucursal #${id}`;
  };

  // Cálculo automático de Total, Seña y Resto
  const totalNumerico = parseFloat(totalInput.replace(",", ".")) || 0;
  const senaNumerica = parseFloat(senaInput.replace(",", ".")) || 0;
  const restoCalculado = Math.max(0, totalNumerico - senaNumerica);

  // Cálculo automático de edición
  const editTotalNumerico = parseFloat(editTotalInput.replace(",", ".")) || 0;
  const editSenaNumerica = parseFloat(editSenaInput.replace(",", ".")) || 0;
  const editRestoCalculado = Math.max(0, editTotalNumerico - editSenaNumerica);

  // Próximo número correlativo estimado
  const proximoNumero = useMemo(() => {
    if (!ordenes || ordenes.length === 0) return 1;
    const maxId = ordenes.reduce((max, o) => Math.max(max, Number(o.id) || 0), 0);
    return maxId + 1;
  }, [ordenes]);

  // Limpiar URL de objeto cuando cambia el archivo
  useEffect(() => {
    return () => {
      if (archivoPreviewUrl && archivoPreviewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(archivoPreviewUrl);
      }
    };
  }, [archivoPreviewUrl]);

  const abrirModalOrden = (ord: OrdenTrabajo, iniciarEnEdicion = false) => {
    setOrdenModal(ord);
    setEditFecha(ord.fecha || hoyISO);
    setEditNombre(ord.cliente_nombre || "");
    setEditTelefono(ord.cliente_telefono || "");
    setEditTipoTrabajo(ord.tipo_trabajo || "IMPRESIONES");
    setEditDescripcion(ord.descripcion || "");
    setEditDtfCantidad(String(ord.dtf_cantidad || 1));
    setEditDtfTalle(ord.dtf_talle || "");
    setEditDtfColor(ord.dtf_color || "");
    setEditFechaEntrega(ord.fecha_entrega || "");
    setEditHoraEntrega(ord.hora_entrega || "");
    setEditTotalInput(ord.total !== null && ord.total !== undefined ? String(ord.total) : "");
    setEditSenaInput(ord.sena !== null && ord.sena !== undefined ? String(ord.sena) : "");
    setEditEstado(ord.estado || "Pendiente");
    setEditSucursalOrigenId(ord.sucursal_origen_id ? String(ord.sucursal_origen_id) : "");
    setEditSucursalProduccionId(ord.sucursal_produccion_id ? String(ord.sucursal_produccion_id) : "");
    setEditSucursalRetiroId(ord.sucursal_retiro_id ? String(ord.sucursal_retiro_id) : "");
    setEditArchivoSeleccionado(null);
    setEditArchivoNombre("");
    setEditandoModal(iniciarEnEdicion);
  };

  const cerrarModalOrden = () => {
    setOrdenModal(null);
    setEditandoModal(false);
    setEditArchivoSeleccionado(null);
    setEditArchivoNombre("");
  };

  const handleSeleccionarArchivo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (archivoPreviewUrl && archivoPreviewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(archivoPreviewUrl);
    }
    setArchivoSeleccionado(file);
    setNombreArchivo(file.name);
    if (esImagenPrevisualizable(file.name, file.type) || esPDF(file.name, file.type)) {
      setArchivoPreviewUrl(URL.createObjectURL(file));
    } else {
      setArchivoPreviewUrl(null);
    }
  };

  const limpiarFormulario = () => {
    setFecha(hoyISO);
    setNombre("");
    setTelefono("");
    setTipoTrabajo("IMPRESIONES");
    setDescripcion("");
    setDtfCantidad("1");
    setDtfTalle("");
    setDtfColor("");
    setFechaEntrega("");
    setHoraEntrega("");
    setTotalInput("");
    setSenaInput("");
    if (sucursales.length > 0) {
      const def = String(sucursales[0].id);
      setSucursalOrigenId(def);
      setSucursalProduccionId(def);
      setSucursalRetiroId(def);
    }
    if (archivoPreviewUrl && archivoPreviewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(archivoPreviewUrl);
    }
    setArchivoSeleccionado(null);
    setArchivoPreviewUrl(null);
    setNombreArchivo("");
  };

  const construirDatosComprobante = (): OrdenTrabajo => {
    if (ordenActivaImpresion) return ordenActivaImpresion;
    return {
      id: proximoNumero,
      numero_orden: formatearNumeroOrden(proximoNumero),
      fecha,
      cliente_nombre: nombre.trim(),
      cliente_telefono: telefono.trim(),
      tipo_trabajo: tipoTrabajo,
      descripcion: descripcion.trim(),
      dtf_cantidad: tipoTrabajo === "DTF" ? dtfCantidad : null,
      dtf_talle: tipoTrabajo === "DTF" ? dtfTalle.trim() : null,
      dtf_color: tipoTrabajo === "DTF" ? dtfColor.trim() : null,
      fecha_entrega: fechaEntrega,
      hora_entrega: horaEntrega,
      total: totalNumerico,
      sena: senaNumerica,
      resto: restoCalculado,
      estado: "Pendiente",
      archivo_nombre: nombreArchivo || null,
      sucursal_origen_id: sucursalOrigenId ? Number(sucursalOrigenId) : null,
      sucursal_produccion_id: sucursalProduccionId ? Number(sucursalProduccionId) : null,
      sucursal_retiro_id: sucursalRetiroId ? Number(sucursalRetiroId) : null,
    };
  };

  const subirArchivoProyecto = async (
    file: File
  ): Promise<{ url: string; nombre: string; tipo: string } | null> => {
    try {
      const ext = file.name.includes(".") ? file.name.split(".").pop() : "bin";
      const nombreLimpio = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const ruta = `${Date.now()}_${nombreLimpio}`;

      const { error: uploadError } = await supabase.storage
        .from("ordenes-archivos")
        .upload(ruta, file, {
          cacheControl: "3600",
          upsert: false,
          contentType: file.type || `application/${ext}`,
        });

      if (uploadError) {
        console.error("Error subiendo archivo a Storage:", uploadError);
        toast.error(
          "No se pudo subir el archivo al bucket 'ordenes-archivos'. Verificá el SQL de Storage."
        );
        return null;
      }

      const { data: publicData } = supabase.storage
        .from("ordenes-archivos")
        .getPublicUrl(ruta);

      return {
        url: publicData.publicUrl,
        nombre: file.name,
        tipo: file.type || ext || "application/octet-stream",
      };
    } catch (err) {
      console.error("Error inesperado al subir archivo:", err);
      return null;
    }
  };

  const handleGuardarOrden = async (imprimirLuego = false) => {
    if (!nombre.trim()) {
      toast.error("Ingresá el nombre del cliente");
      return;
    }

    try {
      setGuardando(true);

      let archivoSubido: { url: string; nombre: string; tipo: string } | null = null;
      if (archivoSeleccionado) {
        archivoSubido = await subirArchivoProyecto(archivoSeleccionado);
      }

      const detalleCompleto =
        tipoTrabajo === "DTF"
          ? `[DTF - Cant: ${dtfCantidad || 1} | Talle: ${dtfTalle || "-"} | Color: ${dtfColor || "-"}] ${descripcion.trim()}`
          : `[${tipoTrabajo}] ${descripcion.trim()}`;

      const payload: Record<string, any> = {
        fecha,
        cliente_nombre: nombre.trim(),
        cliente_telefono: telefono.trim(),
        tipo_trabajo: tipoTrabajo,
        descripcion: detalleCompleto.trim(),
        dtf_cantidad: tipoTrabajo === "DTF" ? Number(dtfCantidad) || 1 : null,
        dtf_talle: tipoTrabajo === "DTF" ? dtfTalle.trim() : null,
        dtf_color: tipoTrabajo === "DTF" ? dtfColor.trim() : null,
        fecha_entrega: fechaEntrega || null,
        hora_entrega: horaEntrega || null,
        total: totalNumerico,
        sena: senaNumerica,
        resto: restoCalculado,
        estado: "Pendiente",
        archivo_url: archivoSubido?.url || null,
        archivo_nombre: archivoSubido?.nombre || null,
        archivo_tipo: archivoSubido?.tipo || null,
        sucursal_origen_id: sucursalOrigenId ? Number(sucursalOrigenId) : null,
        sucursal_produccion_id: sucursalProduccionId ? Number(sucursalProduccionId) : null,
        sucursal_retiro_id: sucursalRetiroId ? Number(sucursalRetiroId) : null,
      };

      const { data, error } = await supabase
        .from("ordenes")
        .insert([payload])
        .select()
        .single();

      if (error) {
        console.error("Error guardando orden:", error);
        toast.error(
          "No se pudo guardar en Supabase. Revisá las columnas de la tabla 'ordenes'."
        );
        return;
      }

      const nuevaOrden: OrdenTrabajo = {
        ...payload,
        ...data,
        numero_orden: formatearNumeroOrden(data.id),
      };

      setOrdenes((prev) => [nuevaOrden, ...prev]);
      setOrdenActivaImpresion(nuevaOrden);
      toast.exito(`Orden N° ${formatearNumeroOrden(data.id)} guardada`);

      if (onRecargar) await onRecargar();

      if (imprimirLuego) {
        setTimeout(() => {
          window.print();
        }, 200);
      }
    } catch (err) {
      console.error(err);
      toast.error("Error inesperado al registrar la orden");
    } finally {
      setGuardando(false);
    }
  };

  const handleGuardarEdicionOrden = async () => {
    if (!ordenModal) return;
    if (!editNombre.trim()) {
      toast.error("Ingresá el nombre del cliente");
      return;
    }

    try {
      setGuardandoEdicion(true);

      let nuevoArchivoUrl = ordenModal.archivo_url || null;
      let nuevoArchivoNombre = ordenModal.archivo_nombre || null;
      let nuevoArchivoTipo = ordenModal.archivo_tipo || null;

      if (editArchivoSeleccionado) {
        const subido = await subirArchivoProyecto(editArchivoSeleccionado);
        if (subido) {
          if (ordenModal.archivo_url && ordenModal.archivo_url.includes("/ordenes-archivos/")) {
            const rutaAnterior = ordenModal.archivo_url.split("/ordenes-archivos/")[1];
            if (rutaAnterior) {
              await supabase.storage
                .from("ordenes-archivos")
                .remove([decodeURIComponent(rutaAnterior)]);
            }
          }
          nuevoArchivoUrl = subido.url;
          nuevoArchivoNombre = subido.nombre;
          nuevoArchivoTipo = subido.tipo;
        }
      }

      const payloadUpdate: Record<string, any> = {
        fecha: editFecha || ordenModal.fecha || hoyISO,
        cliente_nombre: editNombre.trim(),
        cliente_telefono: editTelefono.trim(),
        tipo_trabajo: editTipoTrabajo,
        descripcion: editDescripcion.trim(),
        dtf_cantidad: editTipoTrabajo === "DTF" ? Number(editDtfCantidad) || 1 : null,
        dtf_talle: editTipoTrabajo === "DTF" ? editDtfTalle.trim() : null,
        dtf_color: editTipoTrabajo === "DTF" ? editDtfColor.trim() : null,
        fecha_entrega: editFechaEntrega || null,
        hora_entrega: editHoraEntrega || null,
        total: editTotalNumerico,
        sena: editSenaNumerica,
        resto: editRestoCalculado,
        estado: editEstado || "Pendiente",
        archivo_url: nuevoArchivoUrl,
        archivo_nombre: nuevoArchivoNombre,
        archivo_tipo: nuevoArchivoTipo,
        sucursal_origen_id: editSucursalOrigenId ? Number(editSucursalOrigenId) : null,
        sucursal_produccion_id: editSucursalProduccionId ? Number(editSucursalProduccionId) : null,
        sucursal_retiro_id: editSucursalRetiroId ? Number(editSucursalRetiroId) : null,
      };

      const { error } = await supabase
        .from("ordenes")
        .update(payloadUpdate)
        .eq("id", Number(ordenModal.id));

      if (error) {
        console.error("Error actualizando orden:", {
          message: error.message,
          details: error.details,
          hint: error.hint,
          code: error.code,
        });
        toast.error(`Error Supabase: ${error.message || "Revisá permisos RLS o columnas"}`);
        return;
      }

      const ordenActualizada: OrdenTrabajo = {
        ...ordenModal,
        ...payloadUpdate,
        numero_orden: formatearNumeroOrden(ordenModal.id),
      };

      setOrdenes((prev) =>
        prev.map((o) => (o.id === ordenModal.id ? ordenActualizada : o))
      );

      if (ordenActivaImpresion?.id === ordenModal.id) {
        setOrdenActivaImpresion(ordenActualizada);
      }

      setOrdenModal(ordenActualizada);
      setEditandoModal(false);
      setEditArchivoSeleccionado(null);
      setEditArchivoNombre("");
      toast.exito(`Orden N° ${formatearNumeroOrden(ordenModal.id)} actualizada`);

      if (onRecargar) await onRecargar();
    } catch (err: any) {
      console.error("Excepción al editar orden:", err);
      toast.error(err?.message || "Error inesperado al editar la orden");
    } finally {
      setGuardandoEdicion(false);
    }
  };

  const handleCambiarEstado = async (id: number, nuevoEstado: string) => {
    try {
      const { error } = await supabase
        .from("ordenes")
        .update({ estado: nuevoEstado })
        .eq("id", id);

      if (error) {
        toast.error("No se pudo actualizar el estado");
        return;
      }

      setOrdenes((prev) =>
        prev.map((o) => (o.id === id ? { ...o, estado: nuevoEstado } : o))
      );
      if (ordenActivaImpresion?.id === id) {
        setOrdenActivaImpresion((prev) =>
          prev ? { ...prev, estado: nuevoEstado } : null
        );
      }
      if (ordenModal?.id === id) {
        setOrdenModal((prev) =>
          prev ? { ...prev, estado: nuevoEstado } : null
        );
        setEditEstado(nuevoEstado);
      }
      toast.exito(`Estado cambiado a ${nuevoEstado}`);
    } catch {
      toast.error("Error de conexión al actualizar estado");
    }
  };

  const handleBorrarOrden = async (orden: OrdenTrabajo) => {
    const nro = formatearNumeroOrden(orden.id);
    const confirmar = window.confirm(
      `¿Seguro que querés borrar la Orden N° ${nro} de ${orden.cliente_nombre || "este cliente"}? Esta acción no se puede deshacer.`
    );
    if (!confirmar) return;

    try {
      setEliminandoId(orden.id);

      // Si tenía archivo en Storage, intentamos limpiar el objeto también
      if (orden.archivo_url && orden.archivo_url.includes("/ordenes-archivos/")) {
        const rutaArchivo = orden.archivo_url.split("/ordenes-archivos/")[1];
        if (rutaArchivo) {
          await supabase.storage
            .from("ordenes-archivos")
            .remove([decodeURIComponent(rutaArchivo)]);
        }
      }

      const { error } = await supabase
        .from("ordenes")
        .delete()
        .eq("id", orden.id);

      if (error) {
        console.error("Error eliminando orden:", error);
        toast.error("No se pudo borrar la orden en Supabase");
        return;
      }

      setOrdenes((prev) => prev.filter((o) => o.id !== orden.id));
      if (ordenActivaImpresion?.id === orden.id) {
        setOrdenActivaImpresion(null);
        limpiarFormulario();
      }
      if (ordenModal?.id === orden.id) {
        cerrarModalOrden();
      }
      toast.exito(`Orden N° ${nro} eliminada`);

      if (onRecargar) await onRecargar();
    } catch (err) {
      console.error(err);
      toast.error("Error de conexión al borrar la orden");
    } finally {
      setEliminandoId(null);
    }
  };

  const handleCopiarTelefono = async (tel: string) => {
    const limpio = tel.trim();
    if (!limpio) {
      toast.error("La orden no tiene teléfono cargado");
      return;
    }
    try {
      await navigator.clipboard.writeText(limpio);
      toast.exito(`Teléfono copiado: ${limpio}`);
    } catch {
      toast.error("No se pudo copiar el teléfono");
    }
  };

  const handleDescargarArchivo = async (url: string, nombreOriginal?: string | null) => {
    try {
      const response = await fetch(url);
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = nombreOriginal || "proyecto_grafprint";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(blobUrl);
      toast.exito(`Descargando ${nombreOriginal || "archivo"}...`);
    } catch {
      window.open(url, "_blank", "noopener,noreferrer");
    }
  };

  const handleEnviarWhatsApp = async (orden: OrdenTrabajo) => {
    const telRaw = String(orden.cliente_telefono || "").trim();
    if (!telRaw) {
      toast.error("Cargá un número de teléfono primero");
      return;
    }

    try {
      await navigator.clipboard.writeText(telRaw);
    } catch {
      // Ignoramos si el navegador bloquea clipboard sin foco
    }

    const telWa = limpiarTelefonoWhatsApp(telRaw);
    const nro = formatearNumeroOrden(orden.id);
    const total = formatearMoneda(orden.total);
    const sena = formatearMoneda(orden.sena);
    const resto = formatearMoneda(orden.resto);
    const sucRetiro = orden.sucursal_retiro_id
      ? obtenerNombreSucursal(orden.sucursal_retiro_id)
      : "";

    const lineas = [
      `Hola *${orden.cliente_nombre || "Cliente"}*! Te escribimos de *GRAFPRINT*.`,
      `📋 *Orden de Trabajo N° ${nro}*`,
      `🖨️ *Trabajo:* ${orden.tipo_trabajo || "Gráfica"}`,
      orden.tipo_trabajo === "DTF"
        ? `👕 *DTF Remera:* Cant: ${orden.dtf_cantidad || 1} | Talle: ${orden.dtf_talle || "-"} | Color: ${orden.dtf_color || "-"}`
        : "",
      orden.descripcion ? `📝 *Detalle:* ${orden.descripcion}` : "",
      sucRetiro ? `📍 *Sucursal de retiro:* ${sucRetiro}` : "",
      orden.fecha_entrega
        ? `📅 *Entrega estimada:* ${orden.fecha_entrega}${orden.hora_entrega ? ` a las ${orden.hora_entrega} hs` : ""}`
        : "",
      `💰 *Total:* $${total} | *Seña:* $${sena} | *Resto a abonar:* $${resto}`,
      `📌 *Estado:* ${orden.estado || "Pendiente"}`,
    ].filter(Boolean);

    const texto = encodeURIComponent(lineas.join("\n"));
    toast.exito(`Teléfono ${telRaw} copiado y abriendo WhatsApp...`);
    window.open(`https://wa.me/${telWa}?text=${texto}`, "_blank", "noopener,noreferrer");
  };

  const ordenesFiltradas = useMemo(() => {
    return ordenes.filter((o) => {
      const coincideEstado =
        filtroEstado === "TODOS" ||
        String(o.estado || "Pendiente").toLowerCase() ===
          filtroEstado.toLowerCase();

      if (!coincideEstado) return false;

      const coincideSucursal =
        filtroSucursal === "TODAS" ||
        Number(o.sucursal_origen_id) === Number(filtroSucursal) ||
        Number(o.sucursal_produccion_id) === Number(filtroSucursal) ||
        Number(o.sucursal_retiro_id) === Number(filtroSucursal);

      if (!coincideSucursal) return false;

      if (!busqueda.trim()) return true;

      const q = busqueda.toLowerCase();
      return (
        String(o.id).includes(q) ||
        String(o.cliente_nombre || "").toLowerCase().includes(q) ||
        String(o.cliente_telefono || "").toLowerCase().includes(q) ||
        String(o.tipo_trabajo || "").toLowerCase().includes(q) ||
        String(o.descripcion || "").toLowerCase().includes(q)
      );
    });
  }, [ordenes, busqueda, filtroEstado, filtroSucursal]);

  // Datos activos para la hoja A4 de impresión / vista previa
  const comprobante = construirDatosComprobante();
  const [anioComp, mesComp, diaComp] = (comprobante.fecha || hoyISO).split("-");

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
      {/* Estilos específicos para impresión A4 limpia */}
      <style>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 10mm;
          }
          body * {
            visibility: hidden;
          }
          #zona-impresion-a4,
          #zona-impresion-a4 * {
            visibility: visible;
          }
          #zona-impresion-a4 {
            position: fixed;
            left: 0;
            top: 0;
            width: 100%;
            max-width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
            color: #000000 !important;
            box-shadow: none !important;
          }
        }
      `}</style>

      {/* Cabecera de módulo (no se imprime) */}
      <div
        className="tarjeta no-imprimir"
        style={{
          padding: esMovil ? "16px" : "20px 24px",
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "12px",
        }}
      >
        <div>
          <h2 style={{ margin: 0, fontSize: "1.3rem", fontWeight: 800 }}>
            Órdenes de Trabajo — GRAFPRINT
          </h2>
          <p style={{ margin: "4px 0 0", fontSize: "0.85rem", color: theme.subtext }}>
            Carga de trabajos gráficos, circuito por sucursales, DTF con boceto, proyectos vectoriales sin pérdida e impresión A4
          </p>
        </div>

        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
          {ordenActivaImpresion && (
            <button
              type="button"
              onClick={() => {
                setOrdenActivaImpresion(null);
                limpiarFormulario();
              }}
              style={{
                padding: "10px 16px",
                borderRadius: "10px",
                border: `1px solid ${theme.border}`,
                background: theme.cardAlt,
                color: theme.text,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              + Nueva Orden
            </button>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            style={{
              padding: "10px 18px",
              borderRadius: "10px",
              border: "none",
              background: "var(--accent)",
              color: "#ffffff",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            🖨️ Imprimir Orden A4
          </button>
        </div>
      </div>

      {/* GRID PRINCIPAL: Formulario a la izquierda + Comprobante A4 a la derecha */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: esMovil ? "1fr" : "minmax(340px, 1fr) minmax(420px, 1.1fr)",
          gap: "20px",
          alignItems: "start",
        }}
      >
        {/* PANEL DE CARGA (NO SE IMPRIME) */}
        <div
          className="tarjeta no-imprimir"
          style={{
            padding: esMovil ? "16px" : "22px",
            display: "flex",
            flexDirection: "column",
            gap: "14px",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              borderBottom: `1px solid ${theme.border}`,
              paddingBottom: "10px",
            }}
          >
            <span style={{ fontWeight: 800, fontSize: "1rem" }}>
              {ordenActivaImpresion
                ? `Orden Guardada N° ${formatearNumeroOrden(ordenActivaImpresion.id)}`
                : `Nueva Orden N° ${formatearNumeroOrden(proximoNumero)}`}
            </span>
            <span
              style={{
                fontSize: "0.75rem",
                fontWeight: 700,
                padding: "4px 10px",
                borderRadius: "999px",
                background: "var(--accent-soft)",
                color: "var(--accent)",
              }}
            >
              Fecha auto: {hoyISO}
            </span>
          </div>

          {/* Fecha y Nombre */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: esMovil ? "1fr" : "150px 1fr",
              gap: "10px",
            }}
          >
            <div>
              <label className="etiqueta" style={{ display: "block", marginBottom: 4 }}>
                Fecha
              </label>
              <input
                type="date"
                value={ordenActivaImpresion ? ordenActivaImpresion.fecha || hoyISO : fecha}
                disabled={!!ordenActivaImpresion}
                onChange={(e) => setFecha(e.target.value)}
                style={{ width: "100%", padding: "10px 12px" }}
              />
            </div>

            <div>
              <label className="etiqueta" style={{ display: "block", marginBottom: 4 }}>
                Nombre del Cliente *
              </label>
              <input
                type="text"
                placeholder="Ej: Juan Pérez"
                value={
                  ordenActivaImpresion
                    ? ordenActivaImpresion.cliente_nombre || ""
                    : nombre
                }
                disabled={!!ordenActivaImpresion}
                onChange={(e) => setNombre(e.target.value)}
                style={{ width: "100%", padding: "10px 12px" }}
              />
            </div>
          </div>

          <div>
            <label className="etiqueta" style={{ display: "block", marginBottom: 4 }}>
              Teléfono (WhatsApp)
            </label>
            <div style={{ display: "flex", gap: "8px" }}>
              <input
                type="tel"
                placeholder="Ej: 2616545775"
                value={
                  ordenActivaImpresion
                    ? ordenActivaImpresion.cliente_telefono || ""
                    : telefono
                }
                disabled={!!ordenActivaImpresion}
                onChange={(e) => setTelefono(e.target.value)}
                style={{ flex: 1, padding: "10px 12px" }}
              />
              <button
                type="button"
                onClick={() =>
                  handleCopiarTelefono(
                    ordenActivaImpresion
                      ? String(ordenActivaImpresion.cliente_telefono || "")
                      : telefono
                  )
                }
                title="Copiar número de teléfono"
                style={{
                  padding: "0 12px",
                  borderRadius: "10px",
                  border: `1px solid ${theme.border}`,
                  background: theme.cardAlt,
                  color: theme.text,
                  cursor: "pointer",
                  fontWeight: 600,
                  fontSize: "0.82rem",
                }}
              >
                📋 Copiar
              </button>
              <button
                type="button"
                onClick={() => handleEnviarWhatsApp(comprobante)}
                title="Copiar número y enviar detalle por WhatsApp"
                style={{
                  padding: "0 14px",
                  borderRadius: "10px",
                  border: "none",
                  background: "#16a34a",
                  color: "#ffffff",
                  cursor: "pointer",
                  fontWeight: 700,
                  fontSize: "0.82rem",
                }}
              >
                💬 WhatsApp
              </button>
            </div>
          </div>

          {/* Circuito de Sucursales: Ingreso / Producción / Retiro */}
          <div
            style={{
              padding: "12px",
              borderRadius: "12px",
              border: `1px solid ${theme.border}`,
              background: theme.cardAlt,
              display: "flex",
              flexDirection: "column",
              gap: "10px",
            }}
          >
            <div
              style={{
                fontSize: "0.75rem",
                fontWeight: 800,
                color: "var(--accent)",
                textTransform: "uppercase",
                letterSpacing: "0.04em",
              }}
            >
              🏢 Circuito de Sucursales del Pedido
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: esMovil ? "1fr" : "repeat(3, 1fr)",
                gap: "8px",
              }}
            >
              <div>
                <label className="etiqueta" style={{ display: "block", marginBottom: 4 }}>
                  1. Ingresó en
                </label>
                <select
                  disabled={!!ordenActivaImpresion}
                  value={
                    ordenActivaImpresion
                      ? String(ordenActivaImpresion.sucursal_origen_id || "")
                      : sucursalOrigenId
                  }
                  onChange={(e) => {
                    const val = e.target.value;
                    setSucursalOrigenId(val);
                    if (sucursalProduccionId === sucursalOrigenId) setSucursalProduccionId(val);
                    if (sucursalRetiroId === sucursalOrigenId) setSucursalRetiroId(val);
                  }}
                  style={{ width: "100%", padding: "9px 10px", fontWeight: 700 }}
                >
                  <option value="">Seleccionar...</option>
                  {sucursales.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nombre}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="etiqueta" style={{ display: "block", marginBottom: 4 }}>
                  2. Se realiza en
                </label>
                <select
                  disabled={!!ordenActivaImpresion}
                  value={
                    ordenActivaImpresion
                      ? String(ordenActivaImpresion.sucursal_produccion_id || "")
                      : sucursalProduccionId
                  }
                  onChange={(e) => setSucursalProduccionId(e.target.value)}
                  style={{ width: "100%", padding: "9px 10px", fontWeight: 700 }}
                >
                  <option value="">Seleccionar...</option>
                  {sucursales.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nombre}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="etiqueta" style={{ display: "block", marginBottom: 4 }}>
                  3. Se retira en
                </label>
                <select
                  disabled={!!ordenActivaImpresion}
                  value={
                    ordenActivaImpresion
                      ? String(ordenActivaImpresion.sucursal_retiro_id || "")
                      : sucursalRetiroId
                  }
                  onChange={(e) => setSucursalRetiroId(e.target.value)}
                  style={{ width: "100%", padding: "9px 10px", fontWeight: 700 }}
                >
                  <option value="">Seleccionar...</option>
                  {sucursales.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nombre}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Selector de trabajo */}
          <div>
            <label className="etiqueta" style={{ display: "block", marginBottom: 6 }}>
              Trabajo a realizar
            </label>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(3, 1fr)",
                gap: "8px",
              }}
            >
              {TIPOS_TRABAJO.map((tipo) => {
                const activo =
                  (ordenActivaImpresion
                    ? ordenActivaImpresion.tipo_trabajo
                    : tipoTrabajo) === tipo;
                return (
                  <button
                    key={tipo}
                    type="button"
                    disabled={!!ordenActivaImpresion}
                    onClick={() => setTipoTrabajo(tipo)}
                    style={{
                      padding: "10px 8px",
                      borderRadius: "10px",
                      border: activo
                        ? "2px solid var(--accent)"
                        : `1px solid ${theme.border}`,
                      background: activo ? "var(--accent-soft)" : theme.cardAlt,
                      color: activo ? "var(--accent)" : theme.text,
                      fontWeight: 800,
                      fontSize: "0.78rem",
                      cursor: ordenActivaImpresion ? "default" : "pointer",
                    }}
                  >
                    {tipo}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Condicional DTF Remera */}
          {(ordenActivaImpresion
            ? ordenActivaImpresion.tipo_trabajo === "DTF"
            : tipoTrabajo === "DTF") && (
            <div
              style={{
                padding: "12px",
                borderRadius: "12px",
                border: `1px dashed var(--accent)`,
                background: "var(--accent-soft)",
                display: "grid",
                gridTemplateColumns: "repeat(3, 1fr)",
                gap: "10px",
              }}
            >
              <div>
                <label className="etiqueta" style={{ display: "block", marginBottom: 4 }}>
                  Cantidad
                </label>
                <input
                  type="number"
                  min={1}
                  value={
                    ordenActivaImpresion
                      ? ordenActivaImpresion.dtf_cantidad || 1
                      : dtfCantidad
                  }
                  disabled={!!ordenActivaImpresion}
                  onChange={(e) => setDtfCantidad(e.target.value)}
                  style={{ width: "100%", padding: "8px 10px" }}
                />
              </div>
              <div>
                <label className="etiqueta" style={{ display: "block", marginBottom: 4 }}>
                  Talle
                </label>
                <input
                  type="text"
                  placeholder="Ej: L / XL"
                  value={
                    ordenActivaImpresion
                      ? ordenActivaImpresion.dtf_talle || ""
                      : dtfTalle
                  }
                  disabled={!!ordenActivaImpresion}
                  onChange={(e) => setDtfTalle(e.target.value)}
                  style={{ width: "100%", padding: "8px 10px" }}
                />
              </div>
              <div>
                <label className="etiqueta" style={{ display: "block", marginBottom: 4 }}>
                  Color
                </label>
                <input
                  type="text"
                  placeholder="Ej: Negra"
                  value={
                    ordenActivaImpresion
                      ? ordenActivaImpresion.dtf_color || ""
                      : dtfColor
                  }
                  disabled={!!ordenActivaImpresion}
                  onChange={(e) => setDtfColor(e.target.value)}
                  style={{ width: "100%", padding: "8px 10px" }}
                />
              </div>
            </div>
          )}

          {/* Descripción / indicaciones */}
          <div>
            <label className="etiqueta" style={{ display: "block", marginBottom: 4 }}>
              Detalle del trabajo / Medidas / Observaciones
            </label>
            <textarea
              rows={3}
              placeholder="Ej: Estampa frente 10x10 cm + espalda 28x35 cm..."
              value={
                ordenActivaImpresion
                  ? ordenActivaImpresion.descripcion || ""
                  : descripcion
              }
              disabled={!!ordenActivaImpresion}
              onChange={(e) => setDescripcion(e.target.value)}
              style={{ width: "100%", padding: "10px 12px", resize: "vertical" }}
            />
          </div>

          {/* Subir archivo vectorial o proyecto original (sin comprimir) */}
          {!ordenActivaImpresion && (
            <div
              style={{
                padding: "12px",
                borderRadius: "12px",
                border: `1px solid ${theme.border}`,
                background: theme.cardAlt,
              }}
            >
              <label className="etiqueta" style={{ display: "block", marginBottom: 4 }}>
                Subir Archivo / Proyecto Vectorizado (Sin pérdida de calidad)
              </label>
              <p style={{ margin: "0 0 8px", fontSize: "0.74rem", color: theme.subtext }}>
                Soporta SVG, CDR, AI, EPS, PDF, PSD, PNG, JPG, ZIP o cualquier formato original. Se guarda intacto en la orden para descargarlo cuando quieras (no se imprime en la hoja).
              </p>
              <input
                type="file"
                accept="*/*"
                onChange={handleSeleccionarArchivo}
                style={{ width: "100%", padding: "8px" }}
              />
              {nombreArchivo && (
                <div style={{ marginTop: "10px", textAlign: "center" }}>
                  {archivoPreviewUrl && esImagenPrevisualizable(nombreArchivo, archivoSeleccionado?.type) && (
                    <img
                      src={archivoPreviewUrl}
                      alt="Preview diseño"
                      style={{
                        maxHeight: "160px",
                        maxWidth: "100%",
                        borderRadius: "8px",
                        border: `1px solid ${theme.border}`,
                        objectFit: "contain",
                        marginBottom: "6px",
                      }}
                    />
                  )}
                  <div
                    style={{
                      fontSize: "0.78rem",
                      color: theme.text,
                      fontWeight: 600,
                      display: "flex",
                      justifyContent: "center",
                      gap: "10px",
                      alignItems: "center",
                      flexWrap: "wrap",
                    }}
                  >
                    <span>📎 {nombreArchivo}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setArchivoSeleccionado(null);
                        setArchivoPreviewUrl(null);
                        setNombreArchivo("");
                      }}
                      style={{
                        border: "none",
                        background: "transparent",
                        color: "var(--danger)",
                        cursor: "pointer",
                        fontWeight: 700,
                      }}
                    >
                      Quitar
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Fecha y hora de entrega */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
            <div>
              <label className="etiqueta" style={{ display: "block", marginBottom: 4 }}>
                Fecha de entrega
              </label>
              <input
                type="date"
                value={
                  ordenActivaImpresion
                    ? ordenActivaImpresion.fecha_entrega || ""
                    : fechaEntrega
                }
                disabled={!!ordenActivaImpresion}
                onChange={(e) => setFechaEntrega(e.target.value)}
                style={{ width: "100%", padding: "10px 12px" }}
              />
            </div>
            <div>
              <label className="etiqueta" style={{ display: "block", marginBottom: 4 }}>
                Hora de entrega
              </label>
              <input
                type="time"
                value={
                  ordenActivaImpresion
                    ? ordenActivaImpresion.hora_entrega || ""
                    : horaEntrega
                }
                disabled={!!ordenActivaImpresion}
                onChange={(e) => setHoraEntrega(e.target.value)}
                style={{ width: "100%", padding: "10px 12px" }}
              />
            </div>
          </div>

          {/* Precios manuales: Total, Seña y Resto automático */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(3, 1fr)",
              gap: "10px",
              paddingTop: "6px",
            }}
          >
            <div>
              <label className="etiqueta" style={{ display: "block", marginBottom: 4 }}>
                Total ($)
              </label>
              <input
                type="number"
                min={0}
                step="100"
                placeholder="0"
                value={
                  ordenActivaImpresion
                    ? Number(ordenActivaImpresion.total) || 0
                    : totalInput
                }
                disabled={!!ordenActivaImpresion}
                onChange={(e) => setTotalInput(e.target.value)}
                className="precio"
                style={{ width: "100%", padding: "10px 12px", fontSize: "1rem" }}
              />
            </div>

            <div>
              <label className="etiqueta" style={{ display: "block", marginBottom: 4 }}>
                Seña ($)
              </label>
              <input
                type="number"
                min={0}
                step="100"
                placeholder="0"
                value={
                  ordenActivaImpresion
                    ? Number(ordenActivaImpresion.sena) || 0
                    : senaInput
                }
                disabled={!!ordenActivaImpresion}
                onChange={(e) => setSenaInput(e.target.value)}
                className="precio"
                style={{ width: "100%", padding: "10px 12px", fontSize: "1rem" }}
              />
            </div>

            <div>
              <label className="etiqueta" style={{ display: "block", marginBottom: 4 }}>
                Resto ($)
              </label>
              <div
                className="precio"
                style={{
                  padding: "10px 12px",
                  borderRadius: "10px",
                  border: `1px solid ${theme.border}`,
                  background: theme.innerBox,
                  fontSize: "1rem",
                  color: "var(--warning)",
                }}
              >
                ${formatearMoneda(comprobante.resto)}
              </div>
            </div>
          </div>

          {/* Botones de acción */}
          {!ordenActivaImpresion && (
            <div style={{ display: "flex", gap: "10px", marginTop: "6px", flexWrap: "wrap" }}>
              <button
                type="button"
                disabled={guardando}
                onClick={() => handleGuardarOrden(false)}
                style={{
                  flex: 1,
                  minWidth: "150px",
                  padding: "12px",
                  borderRadius: "10px",
                  border: `1px solid var(--accent)`,
                  background: "var(--accent-soft)",
                  color: "var(--accent)",
                  fontWeight: 800,
                  cursor: "pointer",
                }}
              >
                {guardando ? "Guardando..." : "💾 Guardar Orden"}
              </button>

              <button
                type="button"
                disabled={guardando}
                onClick={() => handleGuardarOrden(true)}
                style={{
                  flex: 1,
                  minWidth: "170px",
                  padding: "12px",
                  borderRadius: "10px",
                  border: "none",
                  background: "var(--accent)",
                  color: "#ffffff",
                  fontWeight: 800,
                  cursor: "pointer",
                }}
              >
                🖨️ Guardar e Imprimir A4
              </button>
            </div>
          )}
        </div>

        {/* ===================================================================
            VISTA PREVIA / HOJA DE IMPRESIÓN A4 ESTILO TALONARIO GRAFPRINT
           =================================================================== */}
        <div
          id="zona-impresion-a4"
          className="ticket-print"
          style={{
            backgroundColor: "#ffffff",
            color: "#111827",
            border: "2px solid #111827",
            borderRadius: "6px",
            padding: "18px 20px",
            fontFamily: "Arial, Helvetica, sans-serif",
            boxShadow: theme.shadowCard,
          }}
        >
          {/* CABECERA SUPERIOR: ORDEN + FECHA + LOGO GRAFPRINT */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1.1fr 0.9fr",
              borderBottom: "2px solid #111827",
              paddingBottom: "10px",
              gap: "12px",
            }}
          >
            {/* Columna izquierda */}
            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              <div style={{ display: "flex", gap: "8px", alignItems: "flex-start" }}>
                <div style={{ flex: 1 }}>
                  <div
                    style={{
                      backgroundColor: "#374151",
                      color: "#ffffff",
                      fontWeight: 800,
                      fontSize: "0.85rem",
                      padding: "4px 10px",
                      textAlign: "center",
                      letterSpacing: "0.04em",
                    }}
                  >
                    ORDEN DE TRABAJO
                  </div>
                  <div
                    style={{
                      fontSize: "0.55rem",
                      textAlign: "center",
                      marginTop: "2px",
                      fontWeight: 700,
                    }}
                  >
                    DOCUMENTO NO VÁLIDO COMO FACTURA
                  </div>
                </div>

                {/* Caja DIA MES AÑO */}
                <table
                  style={{
                    borderCollapse: "collapse",
                    fontSize: "0.72rem",
                    textAlign: "center",
                  }}
                >
                  <tbody>
                    <tr>
                      <td
                        style={{
                          border: "1.5px solid #111827",
                          padding: "3px 7px",
                          fontWeight: 700,
                        }}
                      >
                        {diaComp || "--"}
                      </td>
                      <td
                        style={{
                          border: "1.5px solid #111827",
                          padding: "3px 7px",
                          fontWeight: 700,
                        }}
                      >
                        {mesComp || "--"}
                      </td>
                      <td
                        style={{
                          border: "1.5px solid #111827",
                          padding: "3px 7px",
                          fontWeight: 700,
                        }}
                      >
                        {anioComp || "----"}
                      </td>
                    </tr>
                    <tr style={{ fontSize: "0.58rem", fontWeight: 700 }}>
                      <td style={{ paddingTop: "2px" }}>DÍA</td>
                      <td style={{ paddingTop: "2px" }}>MES</td>
                      <td style={{ paddingTop: "2px" }}>AÑO</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div style={{ fontSize: "0.82rem", borderBottom: "1px solid #374151", paddingBottom: "3px" }}>
                <strong>Nombre:</strong>{" "}
                <span>{comprobante.cliente_nombre || "____________________________"}</span>
              </div>

              <div style={{ fontSize: "0.82rem", borderBottom: "1px solid #374151", paddingBottom: "3px" }}>
                <strong>Teléfono:</strong>{" "}
                <span>{comprobante.cliente_telefono || "__________________________"}</span>
              </div>

              <div style={{ fontSize: "0.82rem", fontWeight: 700 }}>
                grafprintmza@gmail.com
              </div>
            </div>

            {/* Columna derecha: Logo + Marca GRAFPRINT */}
            <div
              style={{
                borderLeft: "2px solid #111827",
                paddingLeft: "12px",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                textAlign: "center",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "10px",
                }}
              >
                <img
                  src="/assets/logo.png"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src = "/logo.png";
                  }}
                  alt="Logo Grafprint"
                  style={{
                    width: "54px",
                    height: "54px",
                    objectFit: "contain",
                    flexShrink: 0,
                  }}
                />
                <div style={{ textAlign: "left" }}>
                  <div
                    style={{
                      fontSize: "0.68rem",
                      fontStyle: "italic",
                      color: "#374151",
                    }}
                  >
                    Soluciones Gráficas
                  </div>
                  <div
                    style={{
                      fontSize: "1.85rem",
                      fontWeight: 900,
                      letterSpacing: "-0.03em",
                      lineHeight: 1.02,
                      color: "#111827",
                    }}
                  >
                    GrafprinT
                  </div>
                </div>
              </div>

              <div style={{ fontSize: "0.73rem", fontWeight: 700, marginTop: "4px" }}>
                📍 Catamarca 44 - Ciudad - Mendoza
              </div>

              <div
                style={{
                  marginTop: "6px",
                  fontSize: "1rem",
                  fontWeight: 800,
                  letterSpacing: "0.06em",
                  fontFamily: "monospace",
                }}
              >
                N° {formatearNumeroOrden(comprobante.id)}
              </div>
            </div>
          </div>

          {/* FRANJA REDES SOCIALES */}
          <div
            style={{
              backgroundColor: "#374151",
              color: "#ffffff",
              padding: "4px 10px",
              fontSize: "0.76rem",
              fontWeight: 700,
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginTop: "6px",
            }}
          >
            <span>Seguinos y Etiquetanos: @grafprint_mendoza</span>
            <span style={{ letterSpacing: "0.08em" }}>GRAFPRINT</span>
          </div>

          {/* TEXTO LEGAL / INFORMACIÓN IMPORTANTE */}
          <p
            style={{
              fontSize: "0.58rem",
              lineHeight: 1.3,
              margin: "6px 0 10px",
              textAlign: "justify",
              fontWeight: 600,
              color: "#1f2937",
            }}
          >
            INFORMACIÓN IMPORTANTE: TODO TRABAJO CONFIRMADO POR EL CLIENTE, LA CASA NO SE
            RESPONSABILIZA POR CUALQUIER TIPO DE ERROR. UNA VEZ RETIRADO EL TRABAJO NO TIENE
            DEVOLUCIÓN, REVISE SU TRABAJO ANTES DE RETIRARLO. PASADOS LOS 30 DÍAS DE LA FECHA DE
            ENTREGA LOS TRABAJOS NO SERÁN GUARDADOS. MUCHAS GRACIAS!!
          </p>

          {/* BLOQUE CENTRAL: DETALLE + TALLE/COLOR + BOCETO REMERA FRENTE Y ESPALDA */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns:
                comprobante.tipo_trabajo === "DTF" ? "1fr 220px" : "1fr",
              gap: "12px",
              minHeight: "230px",
              borderTop: "1px solid #9ca3af",
              paddingTop: "10px",
            }}
          >
            {/* Izquierda: Rubro, Talle, Color y detalle libre */}
            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              <div
                style={{
                  display: "inline-block",
                  alignSelf: "flex-start",
                  border: "1.5px solid #111827",
                  padding: "3px 10px",
                  fontWeight: 800,
                  fontSize: "0.85rem",
                }}
              >
                TRABAJO: {comprobante.tipo_trabajo || "IMPRESIONES"}
              </div>

              {comprobante.tipo_trabajo === "DTF" && (
                <div style={{ display: "flex", flexDirection: "column", gap: "6px", marginTop: "4px" }}>
                  <div style={{ fontSize: "0.85rem", borderBottom: "1px solid #374151", paddingBottom: "2px" }}>
                    <strong>CANTIDAD:</strong> {comprobante.dtf_cantidad || "1"}
                  </div>
                  <div style={{ fontSize: "0.85rem", borderBottom: "1px solid #374151", paddingBottom: "2px" }}>
                    <strong>TALLE:</strong> {comprobante.dtf_talle || "____________"}
                  </div>
                  <div style={{ fontSize: "0.85rem", borderBottom: "1px solid #374151", paddingBottom: "2px" }}>
                    <strong>COLOR:</strong> {comprobante.dtf_color || "____________"}
                  </div>
                </div>
              )}

              <div
                style={{
                  marginTop: "6px",
                  fontSize: "0.95rem",
                  lineHeight: 1.5,
                  whiteSpace: "pre-wrap",
                  flex: 1,
                }}
              >
                {comprobante.descripcion || "Sin observaciones adicionales."}
              </div>
            </div>

            {/* Derecha: Boceto Remera Frente y Espalda (visible cuando es DTF) */}
            {comprobante.tipo_trabajo === "DTF" && (
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-around",
                  alignItems: "center",
                  gap: "6px",
                }}
              >
                {/* SVG Remera Frente */}
                <div style={{ textAlign: "center" }}>
                  <svg
                    width="98"
                    height="112"
                    viewBox="0 0 120 130"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                  >
                    <path
                      d="M36 14 L46 28 Q60 36 74 28 L84 14 L114 32 L102 56 L88 48 L88 120 L32 120 L32 48 L18 56 L6 32 Z"
                      stroke="#111827"
                      strokeWidth="3.2"
                      fill="#ffffff"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <div style={{ fontSize: "0.72rem", fontWeight: 700, marginTop: "-6px" }}>
                    Frente
                  </div>
                </div>

                {/* SVG Remera Espalda */}
                <div style={{ textAlign: "center" }}>
                  <svg
                    width="98"
                    height="112"
                    viewBox="0 0 120 130"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                  >
                    <path
                      d="M36 14 Q60 22 84 14 L114 32 L102 56 L88 48 L88 120 L32 120 L32 48 L18 56 L6 32 Z"
                      stroke="#111827"
                      strokeWidth="3.2"
                      fill="#ffffff"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <div style={{ fontSize: "0.72rem", fontWeight: 700, marginTop: "-6px" }}>
                    Espalda
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* FECHA DE ENTREGA Y HORA */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              borderTop: "1px solid #9ca3af",
              paddingTop: "8px",
              marginTop: "10px",
              fontSize: "0.85rem",
              fontWeight: 700,
            }}
          >
            <div>
              Fecha de Entrega:{" "}
              <span style={{ borderBottom: "1px solid #111827", padding: "0 12px" }}>
                {comprobante.fecha_entrega || "____ / ____ / ______"}
              </span>
            </div>
            <div>
              Hora:{" "}
              <span style={{ borderBottom: "1px solid #111827", padding: "0 12px" }}>
                {comprobante.hora_entrega || "____ : ____"}
              </span>{" "}
              Hs.
            </div>
          </div>

          {/* CIRCUITO DE SUCURSALES EN LA HOJA IMPRESA */}
          {(comprobante.sucursal_origen_id ||
            comprobante.sucursal_produccion_id ||
            comprobante.sucursal_retiro_id) && (
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: "8px",
                fontSize: "0.72rem",
                fontWeight: 700,
                marginTop: "6px",
                padding: "4px 8px",
                backgroundColor: "#f3f4f6",
                border: "1px solid #9ca3af",
              }}
            >
              <span>📥 Ingresó: {obtenerNombreSucursal(comprobante.sucursal_origen_id)}</span>
              <span>⚙️ Produce: {obtenerNombreSucursal(comprobante.sucursal_produccion_id)}</span>
              <span>📤 Retira: {obtenerNombreSucursal(comprobante.sucursal_retiro_id)}</span>
            </div>
          )}

          {/* ADVERTENCIA RETIRO */}
          <div
            style={{
              textAlign: "center",
              fontSize: "0.6rem",
              fontWeight: 800,
              margin: "8px 0",
              borderTop: "1px solid #111827",
              borderBottom: "1px solid #111827",
              padding: "4px 0",
            }}
          >
            ES DE SUMA IMPORTANCIA TRAER LA ORDEN PARA RETIRAR SU PEDIDO, EN CASO CONTRARIO NO
            PODRÁ RETIRARLO. POR FAVOR NO COMPROMETA AL PERSONAL. MUCHAS GRACIAS!!
          </div>

          {/* PIE DE COMPROBANTE: HORARIOS + TELÉFONOS + CAJAS TOTAL / SEÑA / RESTO */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1.05fr 0.95fr",
              gap: "12px",
              alignItems: "center",
              marginTop: "6px",
            }}
          >
            <div style={{ fontSize: "0.72rem", lineHeight: 1.35 }}>
              <div style={{ fontWeight: 800, fontSize: "0.8rem" }}>
                HORARIO DE ATENCIÓN
              </div>
              <div style={{ fontWeight: 700 }}>LUNES A VIERNES 10:00 A 18:00</div>
              <div style={{ fontWeight: 700 }}>SÁBADOS 10:00 A 13:00</div>
              <div style={{ marginTop: "5px", display: "flex", gap: "12px", fontWeight: 800 }}>
                <div>
                  <div>💬 2616545775</div>
                  <div style={{ fontSize: "0.56rem", fontWeight: 600 }}>SOLO MENSAJES</div>
                </div>
                <div>
                  <div>📞 2615145436</div>
                  <div style={{ fontSize: "0.56rem", fontWeight: 600 }}>LLAMADAS</div>
                </div>
              </div>
            </div>

            {/* Recuadros Total / Seña / Resto */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(3, 1fr)",
                gap: "8px",
                textAlign: "center",
              }}
            >
              <div>
                <div
                  style={{
                    border: "1.5px solid #111827",
                    padding: "8px 4px",
                    fontWeight: 800,
                    fontSize: "0.95rem",
                    minHeight: "36px",
                  }}
                >
                  ${formatearMoneda(comprobante.total)}
                </div>
                <div style={{ fontSize: "0.72rem", fontWeight: 700, marginTop: "2px" }}>
                  Total
                </div>
              </div>

              <div>
                <div
                  style={{
                    border: "1.5px solid #111827",
                    padding: "8px 4px",
                    fontWeight: 800,
                    fontSize: "0.95rem",
                    minHeight: "36px",
                  }}
                >
                  ${formatearMoneda(comprobante.sena)}
                </div>
                <div style={{ fontSize: "0.72rem", fontWeight: 700, marginTop: "2px" }}>
                  Seña
                </div>
              </div>

              <div>
                <div
                  style={{
                    border: "1.5px solid #111827",
                    padding: "8px 4px",
                    fontWeight: 800,
                    fontSize: "0.95rem",
                    minHeight: "36px",
                  }}
                >
                  ${formatearMoneda(comprobante.resto)}
                </div>
                <div style={{ fontSize: "0.72rem", fontWeight: 700, marginTop: "2px" }}>
                  Resto
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ===================================================================
          LISTADO HISTÓRICO DE ÓRDENES GUARDADAS (CLIC ABRE MODAL COMPLETO)
         =================================================================== */}
      <div
        className="tarjeta no-imprimir"
        style={{ padding: esMovil ? "16px" : "20px 24px" }}
      >
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "12px",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: "14px",
          }}
        >
          <div>
            <h3 style={{ margin: 0, fontSize: "1.05rem", fontWeight: 800 }}>
              Historial de Órdenes ({ordenesFiltradas.length})
            </h3>
            <span style={{ fontSize: "0.76rem", color: theme.subtext }}>
              Hacé clic en cualquier orden para abrir su detalle completo, ver el diseño y descargar el archivo original
            </span>
          </div>

          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", flex: 1, maxWidth: "680px" }}>
            <input
              type="text"
              placeholder="Buscar por N°, cliente, teléfono o trabajo..."
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              style={{ flex: 1, minWidth: "180px", padding: "9px 12px" }}
            />
            <select
              value={filtroSucursal}
              onChange={(e) => setFiltroSucursal(e.target.value)}
              style={{ padding: "9px 12px" }}
            >
              <option value="TODAS">Todas las sucursales</option>
              {sucursales.map((s) => (
                <option key={s.id} value={String(s.id)}>
                  📍 {s.nombre}
                </option>
              ))}
            </select>
            <select
              value={filtroEstado}
              onChange={(e) => setFiltroEstado(e.target.value)}
              style={{ padding: "9px 12px" }}
            >
              <option value="TODOS">Todos los estados</option>
              {ESTADOS_ORDEN.map((est) => (
                <option key={est} value={est}>
                  {est}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="tabla-contenedor">
          <table className="tabla">
            <thead>
              <tr>
                <th>N° Orden</th>
                <th>Fecha</th>
                <th>Cliente</th>
                <th>Teléfono</th>
                <th>Trabajo</th>
                <th>Sucursales (Ing. / Prod. / Ret.)</th>
                <th>Archivo</th>
                <th>Total</th>
                <th>Seña</th>
                <th>Resto</th>
                <th>Estado</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {ordenesFiltradas.length === 0 ? (
                <tr>
                  <td
                    colSpan={12}
                    style={{ textAlign: "center", padding: "24px", color: theme.subtext }}
                  >
                    No hay órdenes registradas con ese filtro.
                  </td>
                </tr>
              ) : (
                ordenesFiltradas.map((ord) => (
                  <tr
                    key={ord.id}
                    onClick={() => abrirModalOrden(ord, false)}
                    style={{ cursor: "pointer" }}
                  >
                    <td className="numero" style={{ fontWeight: 800 }}>
                      #{formatearNumeroOrden(ord.id)}
                    </td>
                    <td>{ord.fecha || "-"}</td>
                    <td style={{ fontWeight: 700 }}>{ord.cliente_nombre || "-"}</td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                        <span>{ord.cliente_telefono || "-"}</span>
                        {ord.cliente_telefono && (
                          <button
                            type="button"
                            onClick={() => handleCopiarTelefono(String(ord.cliente_telefono))}
                            title="Copiar teléfono"
                            style={{
                              border: `1px solid ${theme.border}`,
                              background: theme.cardAlt,
                              color: theme.text,
                              borderRadius: "6px",
                              padding: "2px 6px",
                              cursor: "pointer",
                              fontSize: "0.72rem",
                            }}
                          >
                            📋
                          </button>
                        )}
                      </div>
                    </td>
                    <td>
                      <span
                        style={{
                          padding: "3px 8px",
                          borderRadius: "6px",
                          fontSize: "0.75rem",
                          fontWeight: 700,
                          background: "var(--accent-soft)",
                          color: "var(--accent)",
                        }}
                      >
                        {ord.tipo_trabajo || "GRÁFICA"}
                      </span>
                    </td>
                    <td style={{ fontSize: "0.74rem", lineHeight: 1.35 }}>
                      <div>📥 {obtenerNombreSucursal(ord.sucursal_origen_id)}</div>
                      <div>⚙️ {obtenerNombreSucursal(ord.sucursal_produccion_id)}</div>
                      <div>📤 {obtenerNombreSucursal(ord.sucursal_retiro_id)}</div>
                    </td>
                    <td onClick={(e) => e.stopPropagation()}>
                      {ord.archivo_url ? (
                        <button
                          type="button"
                          onClick={() =>
                            handleDescargarArchivo(ord.archivo_url!, ord.archivo_nombre)
                          }
                          title={`Descargar ${ord.archivo_nombre || "proyecto"}`}
                          style={{
                            border: `1px solid ${theme.border}`,
                            background: theme.cardAlt,
                            color: theme.text,
                            borderRadius: "6px",
                            padding: "4px 8px",
                            cursor: "pointer",
                            fontSize: "0.74rem",
                            fontWeight: 700,
                          }}
                        >
                          ⬇️ {ord.archivo_nombre ? ord.archivo_nombre.slice(0, 14) : "Archivo"}
                        </button>
                      ) : (
                        <span style={{ color: theme.muted, fontSize: "0.75rem" }}>—</span>
                      )}
                    </td>
                    <td className="precio">${formatearMoneda(ord.total)}</td>
                    <td className="precio">${formatearMoneda(ord.sena)}</td>
                    <td className="precio" style={{ color: "var(--warning)" }}>
                      ${formatearMoneda(ord.resto)}
                    </td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <select
                        value={ord.estado || "Pendiente"}
                        onChange={(e) => handleCambiarEstado(ord.id, e.target.value)}
                        style={{ padding: "5px 8px", fontSize: "0.8rem" }}
                      >
                        {ESTADOS_ORDEN.map((est) => (
                          <option key={est} value={est}>
                            {est}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
                        <button
                          type="button"
                          onClick={() => abrirModalOrden(ord, false)}
                          title="Abrir detalle completo de la orden"
                          style={{
                            padding: "5px 10px",
                            borderRadius: "8px",
                            border: `1px solid ${theme.border}`,
                            background: theme.cardAlt,
                            color: theme.text,
                            cursor: "pointer",
                            fontSize: "0.78rem",
                            fontWeight: 700,
                          }}
                        >
                          👁️ Abrir
                        </button>

                        <button
                          type="button"
                          onClick={() => handleEnviarWhatsApp(ord)}
                          title="Copiar teléfono y enviar por WhatsApp"
                          style={{
                            padding: "5px 10px",
                            borderRadius: "8px",
                            border: "none",
                            background: "#16a34a",
                            color: "#ffffff",
                            cursor: "pointer",
                            fontSize: "0.78rem",
                            fontWeight: 700,
                          }}
                        >
                          💬 WA
                        </button>

                        <button
                          type="button"
                          onClick={() => abrirModalOrden(ord, true)}
                          title="Editar orden"
                          aria-label={`Editar orden ${formatearNumeroOrden(ord.id)}`}
                          style={{
                            padding: "5px 9px",
                            borderRadius: "8px",
                            border: `1px solid var(--accent)`,
                            background: "var(--accent-soft)",
                            color: "var(--accent)",
                            cursor: "pointer",
                            fontSize: "0.82rem",
                            fontWeight: 700,
                          }}
                        >
                          ✏️
                        </button>

                        <button
                          type="button"
                          disabled={eliminandoId === ord.id}
                          onClick={() => handleBorrarOrden(ord)}
                          title="Borrar orden"
                          aria-label={`Borrar orden ${formatearNumeroOrden(ord.id)}`}
                          style={{
                            padding: "5px 9px",
                            borderRadius: "8px",
                            border: "1px solid rgba(239, 68, 68, 0.35)",
                            background: "rgba(239, 68, 68, 0.14)",
                            color: "var(--danger)",
                            cursor: "pointer",
                            fontSize: "0.82rem",
                            fontWeight: 700,
                          }}
                        >
                          {eliminandoId === ord.id ? "⏳" : "🗑️"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ===================================================================
          MODAL DE DETALLE COMPLETO Y EDICIÓN DE ORDEN + ARCHIVO / PROYECTO DTF
         =================================================================== */}
      {ordenModal && (
        <div
          className="no-imprimir"
          onClick={cerrarModalOrden}
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "var(--overlay)",
            zIndex: 2000,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: esMovil ? "12px" : "24px",
            animation: "fadeIn 0.15s ease",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: theme.card,
              color: theme.text,
              border: `1px solid ${theme.border}`,
              borderRadius: "18px",
              width: "100%",
              maxWidth: "820px",
              maxHeight: "90vh",
              overflowY: "auto",
              padding: esMovil ? "18px" : "26px",
              boxShadow: theme.shadowCard,
              display: "flex",
              flexDirection: "column",
              gap: "18px",
            }}
          >
            {/* Header del Modal */}
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "flex-start",
                gap: "12px",
                borderBottom: `1px solid ${theme.border}`,
                paddingBottom: "14px",
              }}
            >
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                  <h3 style={{ margin: 0, fontSize: "1.25rem", fontWeight: 800 }}>
                    {editandoModal
                      ? `Editando Orden N° ${formatearNumeroOrden(ordenModal.id)}`
                      : `Orden de Trabajo N° ${formatearNumeroOrden(ordenModal.id)}`}
                  </h3>
                  <span
                    style={{
                      padding: "4px 10px",
                      borderRadius: "8px",
                      fontSize: "0.78rem",
                      fontWeight: 800,
                      background: "var(--accent-soft)",
                      color: "var(--accent)",
                    }}
                  >
                    {editandoModal ? editTipoTrabajo : ordenModal.tipo_trabajo || "GRÁFICA"}
                  </span>
                </div>
                <p style={{ margin: "4px 0 0", fontSize: "0.82rem", color: theme.subtext }}>
                  Fecha de ingreso: <strong>{ordenModal.fecha || "-"}</strong>
                  {ordenModal.fecha_entrega && !editandoModal && (
                    <>
                      {" "}
                      • Entrega estimada: <strong>{ordenModal.fecha_entrega}</strong>{" "}
                      {ordenModal.hora_entrega ? `(${ordenModal.hora_entrega} hs)` : ""}
                    </>
                  )}
                </p>
              </div>

              <button
                type="button"
                onClick={cerrarModalOrden}
                aria-label="Cerrar modal"
                style={{
                  border: `1px solid ${theme.border}`,
                  background: theme.cardAlt,
                  color: theme.text,
                  borderRadius: "10px",
                  width: "36px",
                  height: "36px",
                  fontSize: "1.1rem",
                  fontWeight: 800,
                  cursor: "pointer",
                }}
              >
                ✕
              </button>
            </div>

            {editandoModal ? (
              /* ==================== MODO EDICIÓN DENTRO DEL MODAL ==================== */
              <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                {/* Fecha, Cliente y Teléfono */}
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: esMovil ? "1fr" : "150px 1fr 1fr",
                    gap: "10px",
                  }}
                >
                  <div>
                    <label className="etiqueta" style={{ display: "block", marginBottom: 4 }}>
                      Fecha de ingreso
                    </label>
                    <input
                      type="date"
                      value={editFecha}
                      onChange={(e) => setEditFecha(e.target.value)}
                      style={{ width: "100%", padding: "9px 12px" }}
                    />
                  </div>
                  <div>
                    <label className="etiqueta" style={{ display: "block", marginBottom: 4 }}>
                      Nombre del Cliente *
                    </label>
                    <input
                      type="text"
                      value={editNombre}
                      onChange={(e) => setEditNombre(e.target.value)}
                      style={{ width: "100%", padding: "9px 12px" }}
                    />
                  </div>
                  <div>
                    <label className="etiqueta" style={{ display: "block", marginBottom: 4 }}>
                      Teléfono (WhatsApp)
                    </label>
                    <input
                      type="tel"
                      value={editTelefono}
                      onChange={(e) => setEditTelefono(e.target.value)}
                      style={{ width: "100%", padding: "9px 12px" }}
                    />
                  </div>
                </div>

                {/* Circuito de sucursales editable */}
                <div
                  style={{
                    padding: "12px",
                    borderRadius: "12px",
                    border: `1px solid ${theme.border}`,
                    background: theme.cardAlt,
                    display: "grid",
                    gridTemplateColumns: esMovil ? "1fr" : "repeat(3, 1fr)",
                    gap: "10px",
                  }}
                >
                  <div>
                    <label className="etiqueta" style={{ display: "block", marginBottom: 4 }}>
                      1. Ingresó en
                    </label>
                    <select
                      value={editSucursalOrigenId}
                      onChange={(e) => setEditSucursalOrigenId(e.target.value)}
                      style={{ width: "100%", padding: "9px 10px", fontWeight: 700 }}
                    >
                      <option value="">Seleccionar...</option>
                      {sucursales.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.nombre}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="etiqueta" style={{ display: "block", marginBottom: 4 }}>
                      2. Se realiza en
                    </label>
                    <select
                      value={editSucursalProduccionId}
                      onChange={(e) => setEditSucursalProduccionId(e.target.value)}
                      style={{ width: "100%", padding: "9px 10px", fontWeight: 700 }}
                    >
                      <option value="">Seleccionar...</option>
                      {sucursales.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.nombre}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="etiqueta" style={{ display: "block", marginBottom: 4 }}>
                      3. Se retira en
                    </label>
                    <select
                      value={editSucursalRetiroId}
                      onChange={(e) => setEditSucursalRetiroId(e.target.value)}
                      style={{ width: "100%", padding: "9px 10px", fontWeight: 700 }}
                    >
                      <option value="">Seleccionar...</option>
                      {sucursales.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.nombre}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Tipo de trabajo */}
                <div>
                  <label className="etiqueta" style={{ display: "block", marginBottom: 6 }}>
                    Trabajo a realizar
                  </label>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(3, 1fr)",
                      gap: "8px",
                    }}
                  >
                    {TIPOS_TRABAJO.map((tipo) => {
                      const activo = editTipoTrabajo === tipo;
                      return (
                        <button
                          key={tipo}
                          type="button"
                          onClick={() => setEditTipoTrabajo(tipo)}
                          style={{
                            padding: "9px 8px",
                            borderRadius: "10px",
                            border: activo
                              ? "2px solid var(--accent)"
                              : `1px solid ${theme.border}`,
                            background: activo ? "var(--accent-soft)" : theme.cardAlt,
                            color: activo ? "var(--accent)" : theme.text,
                            fontWeight: 800,
                            fontSize: "0.78rem",
                            cursor: "pointer",
                          }}
                        >
                          {tipo}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Campos DTF si aplica */}
                {editTipoTrabajo === "DTF" && (
                  <div
                    style={{
                      padding: "12px",
                      borderRadius: "12px",
                      border: "1px dashed var(--accent)",
                      background: "var(--accent-soft)",
                      display: "grid",
                      gridTemplateColumns: "repeat(3, 1fr)",
                      gap: "10px",
                    }}
                  >
                    <div>
                      <label className="etiqueta" style={{ display: "block", marginBottom: 4 }}>
                        Cantidad
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={editDtfCantidad}
                        onChange={(e) => setEditDtfCantidad(e.target.value)}
                        style={{ width: "100%", padding: "8px 10px" }}
                      />
                    </div>
                    <div>
                      <label className="etiqueta" style={{ display: "block", marginBottom: 4 }}>
                        Talle
                      </label>
                      <input
                        type="text"
                        value={editDtfTalle}
                        onChange={(e) => setEditDtfTalle(e.target.value)}
                        style={{ width: "100%", padding: "8px 10px" }}
                      />
                    </div>
                    <div>
                      <label className="etiqueta" style={{ display: "block", marginBottom: 4 }}>
                        Color
                      </label>
                      <input
                        type="text"
                        value={editDtfColor}
                        onChange={(e) => setEditDtfColor(e.target.value)}
                        style={{ width: "100%", padding: "8px 10px" }}
                      />
                    </div>
                  </div>
                )}

                {/* Detalle / Descripción */}
                <div>
                  <label className="etiqueta" style={{ display: "block", marginBottom: 4 }}>
                    Detalle / Observaciones del trabajo
                  </label>
                  <textarea
                    rows={3}
                    value={editDescripcion}
                    onChange={(e) => setEditDescripcion(e.target.value)}
                    style={{ width: "100%", padding: "10px 12px", resize: "vertical" }}
                  />
                </div>

                {/* Fecha entrega, Hora entrega y Estado */}
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: esMovil ? "1fr" : "1fr 1fr 1fr",
                    gap: "10px",
                  }}
                >
                  <div>
                    <label className="etiqueta" style={{ display: "block", marginBottom: 4 }}>
                      Fecha de entrega
                    </label>
                    <input
                      type="date"
                      value={editFechaEntrega}
                      onChange={(e) => setEditFechaEntrega(e.target.value)}
                      style={{ width: "100%", padding: "9px 12px" }}
                    />
                  </div>
                  <div>
                    <label className="etiqueta" style={{ display: "block", marginBottom: 4 }}>
                      Hora de entrega
                    </label>
                    <input
                      type="time"
                      value={editHoraEntrega}
                      onChange={(e) => setEditHoraEntrega(e.target.value)}
                      style={{ width: "100%", padding: "9px 12px" }}
                    />
                  </div>
                  <div>
                    <label className="etiqueta" style={{ display: "block", marginBottom: 4 }}>
                      Estado
                    </label>
                    <select
                      value={editEstado}
                      onChange={(e) => setEditEstado(e.target.value)}
                      style={{ width: "100%", padding: "9px 12px", fontWeight: 700 }}
                    >
                      {ESTADOS_ORDEN.map((est) => (
                        <option key={est} value={est}>
                          {est}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Montos: Total, Seña y Resto automático */}
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(3, 1fr)",
                    gap: "10px",
                  }}
                >
                  <div>
                    <label className="etiqueta" style={{ display: "block", marginBottom: 4 }}>
                      Total ($)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="100"
                      value={editTotalInput}
                      onChange={(e) => setEditTotalInput(e.target.value)}
                      className="precio"
                      style={{ width: "100%", padding: "9px 12px" }}
                    />
                  </div>
                  <div>
                    <label className="etiqueta" style={{ display: "block", marginBottom: 4 }}>
                      Seña ($)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="100"
                      value={editSenaInput}
                      onChange={(e) => setEditSenaInput(e.target.value)}
                      className="precio"
                      style={{ width: "100%", padding: "9px 12px" }}
                    />
                  </div>
                  <div>
                    <label className="etiqueta" style={{ display: "block", marginBottom: 4 }}>
                      Resto ($)
                    </label>
                    <div
                      className="precio"
                      style={{
                        padding: "9px 12px",
                        borderRadius: "10px",
                        border: `1px solid ${theme.border}`,
                        background: theme.innerBox,
                        color: "var(--warning)",
                      }}
                    >
                      ${formatearMoneda(editRestoCalculado)}
                    </div>
                  </div>
                </div>

                {/* Reemplazar archivo opcional */}
                <div
                  style={{
                    padding: "12px",
                    borderRadius: "12px",
                    border: `1px solid ${theme.border}`,
                    background: theme.cardAlt,
                  }}
                >
                  <label className="etiqueta" style={{ display: "block", marginBottom: 4 }}>
                    Reemplazar archivo adjunto (opcional)
                  </label>
                  <div style={{ fontSize: "0.76rem", color: theme.subtext, marginBottom: 6 }}>
                    Archivo actual: <strong>{ordenModal.archivo_nombre || "Ninguno"}</strong>
                  </div>
                  <input
                    type="file"
                    accept="*/*"
                    onChange={(e) => {
                      const f = e.target.files?.[0] || null;
                      setEditArchivoSeleccionado(f);
                      setEditArchivoNombre(f ? f.name : "");
                    }}
                    style={{ width: "100%", padding: "6px" }}
                  />
                  {editArchivoNombre && (
                    <div style={{ fontSize: "0.78rem", marginTop: 6, fontWeight: 700 }}>
                      📎 Nuevo archivo seleccionado: {editArchivoNombre}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              /* ==================== MODO VISUALIZACIÓN DENTRO DEL MODAL ==================== */
              <>
                {/* Circuito de sucursales en el modal */}
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: esMovil ? "1fr" : "repeat(3, 1fr)",
                    gap: "10px",
                    padding: "12px 14px",
                    borderRadius: "12px",
                    border: `1px solid ${theme.border}`,
                    background: theme.cardAlt,
                    fontSize: "0.85rem",
                  }}
                >
                  <div>
                    <div className="etiqueta">1. Ingresó en</div>
                    <div style={{ fontWeight: 800, marginTop: 2 }}>
                      📥 {obtenerNombreSucursal(ordenModal.sucursal_origen_id)}
                    </div>
                  </div>
                  <div>
                    <div className="etiqueta">2. Se realiza en</div>
                    <div style={{ fontWeight: 800, marginTop: 2 }}>
                      ⚙️ {obtenerNombreSucursal(ordenModal.sucursal_produccion_id)}
                    </div>
                  </div>
                  <div>
                    <div className="etiqueta">3. Se retira en</div>
                    <div style={{ fontWeight: 800, marginTop: 2 }}>
                      📤 {obtenerNombreSucursal(ordenModal.sucursal_retiro_id)}
                    </div>
                  </div>
                </div>

                {/* Datos Cliente + Estado */}
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: esMovil ? "1fr" : "1fr 1fr",
                    gap: "14px",
                  }}
                >
                  <div
                    style={{
                      padding: "14px",
                      borderRadius: "12px",
                      border: `1px solid ${theme.border}`,
                      background: theme.cardAlt,
                    }}
                  >
                    <div className="etiqueta">Cliente</div>
                    <div style={{ fontSize: "1.05rem", fontWeight: 800, marginTop: "4px" }}>
                      {ordenModal.cliente_nombre || "-"}
                    </div>
                    <div
                      style={{
                        marginTop: "8px",
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                        flexWrap: "wrap",
                      }}
                    >
                      <span style={{ fontSize: "0.9rem", fontWeight: 600 }}>
                        📱 {ordenModal.cliente_telefono || "Sin teléfono"}
                      </span>
                      {ordenModal.cliente_telefono && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleCopiarTelefono(String(ordenModal.cliente_telefono))}
                            style={{
                              padding: "4px 8px",
                              borderRadius: "6px",
                              border: `1px solid ${theme.border}`,
                              background: theme.card,
                              color: theme.text,
                              fontSize: "0.75rem",
                              fontWeight: 700,
                              cursor: "pointer",
                            }}
                          >
                            📋 Copiar
                          </button>
                          <button
                            type="button"
                            onClick={() => handleEnviarWhatsApp(ordenModal)}
                            style={{
                              padding: "4px 10px",
                              borderRadius: "6px",
                              border: "none",
                              background: "#16a34a",
                              color: "#ffffff",
                              fontSize: "0.75rem",
                              fontWeight: 700,
                              cursor: "pointer",
                            }}
                          >
                            💬 WhatsApp
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  <div
                    style={{
                      padding: "14px",
                      borderRadius: "12px",
                      border: `1px solid ${theme.border}`,
                      background: theme.cardAlt,
                      display: "flex",
                      flexDirection: "column",
                      justifyContent: "space-between",
                      gap: "10px",
                    }}
                  >
                    <div>
                      <label className="etiqueta" style={{ display: "block", marginBottom: 4 }}>
                        Estado de la orden
                      </label>
                      <select
                        value={ordenModal.estado || "Pendiente"}
                        onChange={(e) => handleCambiarEstado(ordenModal.id, e.target.value)}
                        style={{ width: "100%", padding: "9px 12px", fontWeight: 700 }}
                      >
                        {ESTADOS_ORDEN.map((est) => (
                          <option key={est} value={est}>
                            {est}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "8px", textAlign: "center" }}>
                      <div>
                        <div className="etiqueta">Total</div>
                        <div className="precio">${formatearMoneda(ordenModal.total)}</div>
                      </div>
                      <div>
                        <div className="etiqueta">Seña</div>
                        <div className="precio">${formatearMoneda(ordenModal.sena)}</div>
                      </div>
                      <div>
                        <div className="etiqueta">Resto</div>
                        <div className="precio" style={{ color: "var(--warning)" }}>
                          ${formatearMoneda(ordenModal.resto)}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Especificaciones DTF si aplica */}
                {ordenModal.tipo_trabajo === "DTF" && (
                  <div
                    style={{
                      padding: "14px",
                      borderRadius: "12px",
                      border: "1px dashed var(--accent)",
                      background: "var(--accent-soft)",
                      display: "grid",
                      gridTemplateColumns: esMovil ? "1fr" : "1fr 220px",
                      gap: "14px",
                      alignItems: "center",
                    }}
                  >
                    <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                      <div className="etiqueta" style={{ color: "var(--accent)" }}>
                        Especificaciones DTF Remera
                      </div>
                      <div>
                        <strong>Cantidad:</strong> {ordenModal.dtf_cantidad || 1}
                      </div>
                      <div>
                        <strong>Talle:</strong> {ordenModal.dtf_talle || "-"}
                      </div>
                      <div>
                        <strong>Color:</strong> {ordenModal.dtf_color || "-"}
                      </div>
                    </div>

                    {/* Boceto visual frente y espalda en el modal */}
                    <div style={{ display: "flex", justifyContent: "space-around", alignItems: "center" }}>
                      <div style={{ textAlign: "center" }}>
                        <svg width="82" height="94" viewBox="0 0 120 130" fill="none">
                          <path
                            d="M36 14 L46 28 Q60 36 74 28 L84 14 L114 32 L102 56 L88 48 L88 120 L32 120 L32 48 L18 56 L6 32 Z"
                            stroke="currentColor"
                            strokeWidth="3.2"
                            strokeLinejoin="round"
                          />
                        </svg>
                        <div style={{ fontSize: "0.7rem", fontWeight: 700 }}>Frente</div>
                      </div>
                      <div style={{ textAlign: "center" }}>
                        <svg width="82" height="94" viewBox="0 0 120 130" fill="none">
                          <path
                            d="M36 14 Q60 22 84 14 L114 32 L102 56 L88 48 L88 120 L32 120 L32 48 L18 56 L6 32 Z"
                            stroke="currentColor"
                            strokeWidth="3.2"
                            strokeLinejoin="round"
                          />
                        </svg>
                        <div style={{ fontSize: "0.7rem", fontWeight: 700 }}>Espalda</div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Descripción */}
                <div
                  style={{
                    padding: "14px",
                    borderRadius: "12px",
                    border: `1px solid ${theme.border}`,
                    background: theme.cardAlt,
                  }}
                >
                  <div className="etiqueta" style={{ marginBottom: "6px" }}>
                    Detalle / Observaciones del trabajo
                  </div>
                  <div style={{ whiteSpace: "pre-wrap", fontSize: "0.92rem", lineHeight: 1.5 }}>
                    {ordenModal.descripcion || "Sin observaciones."}
                  </div>
                </div>

                {/* Archivo / Imagen / Proyecto Vectorizado adjunto */}
                <div
                  style={{
                    padding: "16px",
                    borderRadius: "12px",
                    border: `1px solid ${theme.border}`,
                    background: theme.cardAlt,
                    display: "flex",
                    flexDirection: "column",
                    gap: "12px",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      flexWrap: "wrap",
                      gap: "10px",
                    }}
                  >
                    <div>
                      <div className="etiqueta">Archivo / Diseño / Proyecto Original</div>
                      <div style={{ fontSize: "0.88rem", fontWeight: 700, marginTop: "2px" }}>
                        {ordenModal.archivo_nombre || "No se adjuntó archivo en esta orden"}
                      </div>
                    </div>

                    {ordenModal.archivo_url && (
                      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                        <a
                          href={ordenModal.archivo_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{
                            padding: "9px 14px",
                            borderRadius: "10px",
                            border: `1px solid ${theme.border}`,
                            background: theme.card,
                            color: theme.text,
                            fontWeight: 700,
                            fontSize: "0.82rem",
                            textDecoration: "none",
                          }}
                        >
                          🔗 Abrir en pestaña
                        </a>
                        <button
                          type="button"
                          onClick={() =>
                            handleDescargarArchivo(
                              ordenModal.archivo_url!,
                              ordenModal.archivo_nombre
                            )
                          }
                          style={{
                            padding: "9px 16px",
                            borderRadius: "10px",
                            border: "none",
                            background: "var(--success)",
                            color: "#ffffff",
                            fontWeight: 800,
                            fontSize: "0.82rem",
                            cursor: "pointer",
                          }}
                        >
                          ⬇️ Descargar Archivo Original
                        </button>
                      </div>
                    )}
                  </div>

                  {ordenModal.archivo_url &&
                    esImagenPrevisualizable(ordenModal.archivo_nombre, ordenModal.archivo_tipo) && (
                      <div
                        style={{
                          textAlign: "center",
                          background: theme.innerBox,
                          padding: "14px",
                          borderRadius: "10px",
                          border: `1px solid ${theme.border}`,
                        }}
                      >
                        <img
                          src={ordenModal.archivo_url}
                          alt={ordenModal.archivo_nombre || "Diseño DTF"}
                          style={{
                            maxWidth: "100%",
                            maxHeight: "340px",
                            objectFit: "contain",
                            borderRadius: "8px",
                          }}
                        />
                      </div>
                    )}

                  {ordenModal.archivo_url &&
                    esPDF(ordenModal.archivo_nombre, ordenModal.archivo_tipo) && (
                      <iframe
                        src={ordenModal.archivo_url}
                        title={ordenModal.archivo_nombre || "Vista previa PDF"}
                        style={{
                          width: "100%",
                          height: "360px",
                          border: `1px solid ${theme.border}`,
                          borderRadius: "10px",
                        }}
                      />
                    )}
                </div>
              </>
            )}

            {/* Footer de acciones del modal */}
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "10px",
                flexWrap: "wrap",
                borderTop: `1px solid ${theme.border}`,
                paddingTop: "14px",
              }}
            >
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                <button
                  type="button"
                  disabled={eliminandoId === ordenModal.id}
                  onClick={() => handleBorrarOrden(ordenModal)}
                  style={{
                    padding: "10px 16px",
                    borderRadius: "10px",
                    border: "1px solid rgba(239, 68, 68, 0.35)",
                    background: "rgba(239, 68, 68, 0.14)",
                    color: "var(--danger)",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  {eliminandoId === ordenModal.id ? "⏳ Eliminando..." : "🗑️ Borrar Orden"}
                </button>

                {!editandoModal && (
                  <button
                    type="button"
                    onClick={() => abrirModalOrden(ordenModal, true)}
                    style={{
                      padding: "10px 16px",
                      borderRadius: "10px",
                      border: "1px solid var(--accent)",
                      background: "var(--accent-soft)",
                      color: "var(--accent)",
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    ✏️ Editar Orden
                  </button>
                )}
              </div>

              <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                {editandoModal ? (
                  <>
                    <button
                      type="button"
                      disabled={guardandoEdicion}
                      onClick={() => setEditandoModal(false)}
                      style={{
                        padding: "10px 16px",
                        borderRadius: "10px",
                        border: `1px solid ${theme.border}`,
                        background: theme.cardAlt,
                        color: theme.text,
                        fontWeight: 700,
                        cursor: "pointer",
                      }}
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      disabled={guardandoEdicion}
                      onClick={handleGuardarEdicionOrden}
                      style={{
                        padding: "10px 18px",
                        borderRadius: "10px",
                        border: "none",
                        background: "var(--success)",
                        color: "#ffffff",
                        fontWeight: 800,
                        cursor: "pointer",
                      }}
                    >
                      {guardandoEdicion ? "Guardando..." : "💾 Guardar Cambios"}
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setOrdenActivaImpresion(ordenModal);
                        cerrarModalOrden();
                        setTimeout(() => {
                          window.print();
                        }, 200);
                      }}
                      style={{
                        padding: "10px 18px",
                        borderRadius: "10px",
                        border: "none",
                        background: "var(--accent)",
                        color: "#ffffff",
                        fontWeight: 800,
                        cursor: "pointer",
                      }}
                    >
                      🖨️ Imprimir Orden A4
                    </button>

                    <button
                      type="button"
                      onClick={cerrarModalOrden}
                      style={{
                        padding: "10px 16px",
                        borderRadius: "10px",
                        border: `1px solid ${theme.border}`,
                        background: theme.cardAlt,
                        color: theme.text,
                        fontWeight: 700,
                        cursor: "pointer",
                      }}
                    >
                      Cerrar
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}