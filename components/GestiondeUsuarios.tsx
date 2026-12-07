"use client";

import React, { useState, useEffect } from 'react';
import { supabase } from '../app/supabase';
import { useToast } from './ui/Avisos';

interface GestionUsuariosProps {
  darkMode: boolean;
  theme: {
    card: string;
    border: string;
    innerBox: string;
    text: string;
    subtext: string;
  };
  isMobile: boolean;
  usuarioActual?: { username?: string; nombre?: string } | null;
}

const SECCIONES_SISTEMA = [
  { id: 'inicio', label: '📊 Inicio / Dashboard' },
  { id: 'ordenes', label: '📦 Gestión de Órdenes' },
  { id: 'caja', label: '🏦 Cierre de Caja y Auditoría' },
];

export default function GestionUsuarios({
  darkMode,
  theme,
  isMobile,
  usuarioActual,
}: GestionUsuariosProps) {
  const toast = useToast();
  const { confirmar } = toast;

  // Verificamos si quien entró es admin (si no se pasa usuarioActual por prop, leemos localStorage como respaldo)
  const esAdmin = React.useMemo(() => {
    if (usuarioActual?.username) return usuarioActual.username.toLowerCase() === 'admin';
    if (typeof window !== 'undefined') {
      try {
        const raw = localStorage.getItem('usuario_sistema') || localStorage.getItem('user');
        if (raw) {
          const parsed = JSON.parse(raw);
          return String(parsed?.username || '').toLowerCase() === 'admin';
        }
      } catch {}
    }
    return true; // Si solo el admin accede a esta pestaña en tu menú, queda habilitado
  }, [usuarioActual]);

  // Estados de Sucursales
  const [sucursales, setSucursales] = useState<any[]>([]);
  const [nuevaSucursal, setNuevaSucursal] = useState({
    nombre: '',
    direccion: '',
    telefono: '',
  });
  const [guardandoSucursal, setGuardandoSucursal] = useState(false);

  // Estados de Usuarios
  const [listaUsuarios, setListaUsuarios] = useState<any[]>([]);
  const [nuevoUsuario, setNuevoUsuario] = useState({
    username: '',
    password: '',
    nombre: '',
    sucursal_id: '',
  });
  const [permisosSeleccionados, setPermisosSeleccionados] = useState<string[]>(['inicio']);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    cargarDatos();
  }, []);

  const cargarDatos = async () => {
    setCargando(true);
    const [resUsuarios, resSucursales] = await Promise.all([
      supabase.from('usuarios_sistema').select('*'),
      supabase.from('sucursales').select('*').order('id', { ascending: true }),
    ]);

    if (!resUsuarios.error && resUsuarios.data) setListaUsuarios(resUsuarios.data);
    if (!resSucursales.error && resSucursales.data) {
      setSucursales(resSucursales.data);
      if (resSucursales.data.length > 0 && !nuevoUsuario.sucursal_id) {
        setNuevaSucursal((prev) => prev);
        setNuevoUsuario((prev) => ({ ...prev, sucursal_id: String(resSucursales.data[0].id) }));
      }
    }
    setCargando(false);
  };

  // --- CRUD SUCURSALES (SOLO ADMIN) ---
  const manejarCrearSucursal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!esAdmin) return toast.avisar("Solo el administrador puede crear sucursales.", 'alerta');
    if (!nuevaSucursal.nombre.trim()) {
      return toast.avisar("Ingresá el nombre de la sucursal.", 'alerta');
    }

    try {
      setGuardandoSucursal(true);
      const { error } = await supabase.from('sucursales').insert([
        {
          nombre: nuevaSucursal.nombre.trim(),
          direccion: nuevaSucursal.direccion.trim() || null,
          telefono: nuevaSucursal.telefono.trim() || null,
          activa: true,
        },
      ]);

      if (error) {
        if (error.code === '23505') return toast.avisar("Ya existe una sucursal con ese nombre.", 'alerta');
        throw error;
      }

      toast.exito(`Sucursal "${nuevaSucursal.nombre.trim()}" creada.`);
      setNuevaSucursal({ nombre: '', direccion: '', telefono: '' });
      await cargarDatos();
    } catch (err: any) {
      toast.error("Error al crear sucursal: " + err.message);
    } finally {
      setGuardandoSucursal(false);
    }
  };

  const eliminarSucursal = async (sucursal: any) => {
    if (!esAdmin) return;
    const ok = await confirmar({
      titulo: 'Eliminar sucursal',
      mensaje: `¿Seguro que querés eliminar "${sucursal.nombre}"? Las órdenes existentes conservarán sus datos pero quedarán sin vínculo a este local.`,
      textoOk: 'Eliminar',
      peligro: true,
    });
    if (!ok) return;

    const { error } = await supabase.from('sucursales').delete().eq('id', sucursal.id);
    if (!error) {
      toast.exito("Sucursal eliminada.");
      await cargarDatos();
    } else {
      toast.error("No se pudo eliminar la sucursal.");
    }
  };

  // --- CRUD USUARIOS ---
  const manejarCrearUsuario = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nuevoUsuario.username || !nuevoUsuario.password || !nuevoUsuario.nombre) {
      return toast.avisar("Por favor, completá todos los campos del empleado.", 'alerta');
    }

    try {
      const payload = {
        username: nuevoUsuario.username.trim().toLowerCase(),
        password: nuevoUsuario.password.trim(),
        nombre: nuevoUsuario.nombre.trim(),
        sucursal_id: nuevoUsuario.sucursal_id ? Number(nuevoUsuario.sucursal_id) : null,
        permisos: permisosSeleccionados,
      };

      const { error } = await supabase.from('usuarios_sistema').insert([payload]);

      if (error) {
        if (error.code === '23505') return toast.avisar("El nombre de usuario ya existe.", 'alerta');
        throw error;
      }

      toast.exito(`Usuario "${payload.nombre}" creado con éxito.`);
      setNuevoUsuario({
        username: '',
        password: '',
        nombre: '',
        sucursal_id: sucursales[0] ? String(sucursales[0].id) : '',
      });
      setPermisosSeleccionados(['inicio']);
      await cargarDatos();
    } catch (err: any) {
      toast.error("Error al registrar: " + err.message);
    }
  };

  const eliminarUsuario = async (username: string) => {
    if (username === 'admin') return toast.avisar("No se puede eliminar el perfil maestro.", 'alerta');
    if (!(await confirmar({
      titulo: 'Dar de baja al usuario',
      mensaje: `¿Seguro que querés dar de baja a ${username}? Perderá el acceso al sistema.`,
      textoOk: 'Dar de baja',
      peligro: true
    }))) return;

    const { error } = await supabase.from('usuarios_sistema').delete().eq('username', username);
    if (!error) {
      setListaUsuarios(listaUsuarios.filter(u => u.username !== username));
    }
  };

  const togglePermisoCheckbox = (id: string) => {
    setPermisosSeleccionados((prev) =>
      prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]
    );
  };

  const nombreSucursalPorId = (id: any) => {
    if (!id) return 'Todas / Sin asignar';
    const encontrada = sucursales.find((s) => Number(s.id) === Number(id));
    return encontrada ? encontrada.nombre : 'Sucursal eliminada';
  };

  const inputStyle: React.CSSProperties = {
    padding: '12px',
    borderRadius: '10px',
    border: `1px solid ${theme.border}`,
    backgroundColor: theme.innerBox,
    color: theme.text,
    outline: 'none',
    fontSize: '15px',
    width: '100%',
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '28px' }}>
      <div>
        <h2 style={{ margin: 0, fontWeight: '900', color: theme.text }}>
          🏢 Gestión de Locales y Usuarios
        </h2>
        <p style={{ margin: '4px 0 0 0', color: theme.subtext }}>
          Administración de sucursales físicas, credenciales de empleados y asignación por local
        </p>
      </div>

      {/* =====================================================================
          BLOQUE 1: GESTIÓN DE SUCURSALES (SOLO ADMIN)
         ===================================================================== */}
      {esAdmin && (
        <div
          style={{
            backgroundColor: theme.card,
            padding: '24px',
            borderRadius: '20px',
            border: `1px solid ${theme.border}`,
            display: 'flex',
            flexDirection: 'column',
            gap: '18px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <div>
              <h3 style={{ margin: 0, color: '#10b981', fontWeight: '800' }}>
                🏪 Sucursales / Locales Habilitados ({sucursales.length})
              </h3>
              <p style={{ margin: '2px 0 0', fontSize: '0.82rem', color: theme.subtext }}>
                Cargá manualmente cada local para seleccionarlo al recibir, producir o entregar órdenes
              </p>
            </div>
            <span style={{ fontSize: '0.72rem', fontWeight: 800, padding: '4px 10px', borderRadius: 999, background: '#10b98122', color: '#10b981' }}>
              SOLO ADMINISTRADOR
            </span>
          </div>

          {/* Formulario alta manual de sucursal */}
          <form
            onSubmit={manejarCrearSucursal}
            style={{
              display: 'grid',
              gridTemplateColumns: isMobile ? '1fr' : '1.2fr 1.2fr 0.9fr auto',
              gap: '12px',
              alignItems: 'center',
            }}
          >
            <input
              type="text"
              placeholder="Nombre del local (Ej: Sucursal Godoy Cruz)"
              required
              value={nuevaSucursal.nombre}
              onChange={(e) => setNuevaSucursal({ ...nuevaSucursal, nombre: e.target.value })}
              style={inputStyle}
            />
            <input
              type="text"
              placeholder="Dirección (Ej: San Martín 1250)"
              value={nuevaSucursal.direccion}
              onChange={(e) => setNuevaSucursal({ ...nuevaSucursal, direccion: e.target.value })}
              style={inputStyle}
            />
            <input
              type="text"
              placeholder="Teléfono / WhatsApp"
              value={nuevaSucursal.telefono}
              onChange={(e) => setNuevaSucursal({ ...nuevaSucursal, telefono: e.target.value })}
              style={inputStyle}
            />
            <button
              type="submit"
              disabled={guardandoSucursal}
              style={{
                backgroundColor: '#10b981',
                color: '#fff',
                border: 'none',
                padding: '12px 18px',
                borderRadius: '10px',
                fontWeight: '800',
                fontSize: '0.92rem',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              {guardandoSucursal ? 'Guardando...' : '+ Agregar Local'}
            </button>
          </form>

          {/* Tarjetas de sucursales cargadas */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
              gap: '12px',
            }}
          >
            {sucursales.map((suc) => (
              <div
                key={suc.id}
                style={{
                  backgroundColor: theme.innerBox,
                  padding: '14px 16px',
                  borderRadius: '14px',
                  border: `1px solid ${theme.border}`,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  gap: '10px',
                }}
              >
                <div>
                  <div style={{ fontWeight: 800, fontSize: '0.98rem', color: theme.text }}>
                    📍 {suc.nombre}
                  </div>
                  <div style={{ fontSize: '0.8rem', color: theme.subtext, marginTop: '3px' }}>
                    {suc.direccion || 'Sin dirección cargada'}
                  </div>
                  {suc.telefono && (
                    <div style={{ fontSize: '0.78rem', color: '#10b981', fontWeight: 700, marginTop: '3px' }}>
                      📱 {suc.telefono}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => eliminarSucursal(suc)}
                  title="Eliminar sucursal"
                  style={{
                    backgroundColor: 'transparent',
                    border: '1px solid #ef444455',
                    color: '#ef4444',
                    borderRadius: '8px',
                    padding: '4px 8px',
                    cursor: 'pointer',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                  }}
                >
                  🗑️
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* =====================================================================
          BLOQUE 2: GESTIÓN DE USUARIOS POR SUCURSAL
         ===================================================================== */}
      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '25px', alignItems: 'flex-start' }}>
        {/* FORMULARIO DE ALTA */}
        <div style={{ backgroundColor: theme.card, padding: '25px', borderRadius: '20px', border: `1px solid ${theme.border}` }}>
          <h3 style={{ margin: '0 0 20px 0', color: '#8b5cf6', fontWeight: '800' }}>➕ Crear Nuevo Usuario</h3>
          <form onSubmit={manejarCrearUsuario} style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
            <input
              type="text"
              placeholder="Nombre completo del Empleado (Ej: Juan Pérez)"
              required
              value={nuevoUsuario.nombre}
              onChange={e => setNuevoUsuario({ ...nuevoUsuario, nombre: e.target.value })}
              style={inputStyle}
            />
            <input
              type="text"
              placeholder="ID / Nombre de Usuario (Ej: vendedor1)"
              required
              value={nuevoUsuario.username}
              onChange={e => setNuevoUsuario({ ...nuevoUsuario, username: e.target.value })}
              style={inputStyle}
            />
            <input
              type="text"
              placeholder="Contraseña de Acceso Directo"
              required
              value={nuevoUsuario.password}
              onChange={e => setNuevoUsuario({ ...nuevoUsuario, password: e.target.value })}
              style={inputStyle}
            />

            <div>
              <label style={{ fontSize: '0.8rem', fontWeight: 'bold', color: theme.subtext, display: 'block', marginBottom: '6px' }}>
                SUCURSAL DONDE TRABAJA EL EMPLEADO:
              </label>
              <select
                value={nuevoUsuario.sucursal_id}
                onChange={(e) => setNuevoUsuario({ ...nuevoUsuario, sucursal_id: e.target.value })}
                style={inputStyle}
              >
                <option value="">-- Todas / Sin sucursal fija --</option>
                {sucursales.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nombre}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ marginTop: '6px' }}>
              <label style={{ fontSize: '0.8rem', fontWeight: 'bold', color: theme.subtext, display: 'block', marginBottom: '10px' }}>
                ASIGNAR PERMISOS DE SECCIÓN:
              </label>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {SECCIONES_SISTEMA.map((sec) => (
                  <label key={sec.id} style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '0.95rem', cursor: 'pointer', color: theme.text }}>
                    <input
                      type="checkbox"
                      checked={permisosSeleccionados.includes(sec.id)}
                      onChange={() => togglePermisoCheckbox(sec.id)}
                      style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                    />
                    {sec.label}
                  </label>
                ))}
              </div>
            </div>

            <button
              type="submit"
              style={{
                backgroundColor: '#8b5cf6',
                color: '#fff',
                border: 'none',
                padding: '12px',
                borderRadius: '10px',
                fontWeight: 'bold',
                fontSize: '1rem',
                cursor: 'pointer',
                marginTop: '10px'
              }}
            >
              💾 DAR DE ALTA EMPLEADO
            </button>
          </form>
        </div>

        {/* LISTADO DE USUARIOS ACTIVOS */}
        <div style={{ backgroundColor: theme.card, padding: '25px', borderRadius: '20px', border: `1px solid ${theme.border}`, display: 'flex', flexDirection: 'column', gap: '15px' }}>
          <h3 style={{ margin: '0 0 10px 0', color: theme.text, fontWeight: '800' }}>📋 Usuarios con Acceso Registrado</h3>

          {cargando ? (
            <p style={{ color: theme.subtext, textAlign: 'center' }}>⏳ Cargando empleados...</p>
          ) : listaUsuarios.filter(u => u.username !== 'admin').length === 0 ? (
            <p style={{ color: theme.subtext, textAlign: 'center', padding: '20px' }}>No hay empleados registrados todavía.</p>
          ) : (
            listaUsuarios.filter(u => u.username !== 'admin').map((u) => (
              <div key={u.username} style={{ backgroundColor: theme.innerBox, padding: '15px', borderRadius: '12px', border: `1px solid ${theme.border}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                <div>
                  <div style={{ fontWeight: 'bold', fontSize: '1.05rem', color: theme.text }}>
                    {u.nombre} <span style={{ color: '#8b5cf6', fontSize: '0.85rem' }}>({u.username})</span>
                  </div>
                  <div style={{ fontSize: '0.8rem', color: '#10b981', fontWeight: 700, marginTop: '3px' }}>
                    📍 {nombreSucursalPorId(u.sucursal_id)}
                  </div>
                  <div style={{ fontSize: '0.85rem', color: theme.subtext, marginTop: '4px' }}>
                    Clave: <code>{u.password}</code>
                  </div>
                  <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap', marginTop: '8px' }}>
                    {(Array.isArray(u.permisos) ? u.permisos : JSON.parse(u.permisos || '[]')).map((p: string) => (
                      <span key={p} style={{ backgroundColor: darkMode ? '#334155' : '#e2e8f0', color: theme.text, fontSize: '0.72rem', padding: '2px 6px', borderRadius: '4px', fontWeight: 'bold' }}>
                        {p === 'caja' ? 'CIERRE CAJA' : p.toUpperCase()}
                      </span>
                    ))}
                  </div>
                </div>
                <button
                  onClick={() => eliminarUsuario(u.username)}
                  style={{ backgroundColor: 'transparent', border: '1px solid #ef4444', color: '#ef4444', borderRadius: '8px', padding: '6px 12px', cursor: 'pointer', fontWeight: 'bold', fontSize: '0.85rem' }}
                >
                  🗑️ Quitar
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}