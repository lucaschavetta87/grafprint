"use client";

import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from '../app/supabase';
import { useToast } from './ui/Avisos';

interface CierreCajaProps {
  darkMode?: boolean;
}

function formatearNumeroOrden(id: number): string {
  return String(id).padStart(8, '0');
}

export default function CierreCaja({ darkMode = true }: CierreCajaProps) {
  const toast = useToast();
  const { confirmar } = toast;
  const [ordenesIngresadasHoy, setOrdenesIngresadasHoy] = useState<any[]>([]);
  const [ordenesEntregadasHoy, setOrdenesEntregadasHoy] = useState<any[]>([]);
  const [cargando, setCargando] = useState(true);
  const [verHistorialCierres, setVerHistorialCierres] = useState(false);
  const [historialCierres, setHistorialCierres] = useState<any[]>([]);
  const [cierreSeleccionado, setCierreSeleccionado] = useState<any | null>(null);

  // Paginación
  const [paginaHistorial, setPaginaHistorial] = useState(1);
  const cierresPorPagina = 10;

  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= 768);
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const theme = {
    card: darkMode ? '#1e293b' : '#ffffff',
    bg: darkMode ? '#0f172a' : '#f8fafc',
    text: darkMode ? '#f8fafc' : '#0f172a',
    subtext: darkMode ? '#94a3b8' : '#64748b',
    border: darkMode ? '#334155' : '#e2e8f0',
    innerBox: darkMode ? '#0f172a' : '#f1f5f9',
    divider: darkMode ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)'
  };

  const cardStyle = (bordeIzquierdo?: string): React.CSSProperties => ({
    backgroundColor: theme.card,
    padding: isMobile ? '22px 16px' : '28px',
    borderRadius: '24px',
    borderTop: `1px solid ${theme.border}`,
    borderRight: `1px solid ${theme.border}`,
    borderBottom: `1px solid ${theme.border}`,
    borderLeft: bordeIzquierdo ? `6px solid ${bordeIzquierdo}` : `1px solid ${theme.border}`,
    boxShadow: darkMode ? '0 10px 25px -5px rgba(0,0,0,0.3)' : '0 4px 20px rgba(0,0,0,0.05)',
    width: '100%',
    transition: 'all 0.3s'
  });

  const hoyStr = useMemo(() => new Date().toLocaleDateString('es-AR'), []);

  const hoyISO = useMemo(() => {
    const d = new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }, []);

  const esFechaDeHoy = (valorFecha?: string | null) => {
    if (!valorFecha) return false;
    if (valorFecha === hoyISO) return true;
    const d = new Date(valorFecha);
    if (isNaN(d.getTime())) return false;
    const hoy = new Date();
    return (
      d.getDate() === hoy.getDate() &&
      d.getMonth() === hoy.getMonth() &&
      d.getFullYear() === hoy.getFullYear()
    );
  };

  // Carga inicial de órdenes del día (ingresadas y entregadas)
  const cargarDatosCaja = async () => {
    try {
      const { data: cierresHoy } = await supabase
        .from('cierres_caja')
        .select('created_at')
        .ilike('fecha_cierre', `%${hoyStr}%`)
        .order('created_at', { ascending: false });

      const ultimoCierreHoy =
        cierresHoy && cierresHoy.length > 0 ? cierresHoy[0].created_at : null;

      const { data: ordenesFetch, error } = await supabase
        .from('ordenes')
        .select('*')
        .order('id', { ascending: false });

      if (!error && ordenesFetch) {
        // 1. Órdenes que entraron en el día (cobro de seña)
        let ingresadas = ordenesFetch.filter((o: any) => {
          if (o.estado === 'Cancelado') return false;
          const entroHoy = esFechaDeHoy(o.fecha) || esFechaDeHoy(o.created_at);
          if (!entroHoy) return false;

          if (ultimoCierreHoy && o.created_at) {
            return new Date(o.created_at).getTime() > new Date(ultimoCierreHoy).getTime();
          }
          return true;
        });

        // 2. Órdenes entregadas en el día (cobro de resto/saldo)
        let entregadas = ordenesFetch.filter((o: any) => {
          if (o.estado !== 'Entregado') return false;
          const fechaRefEntrega = o.updated_at || o.fecha_entrega || o.fecha || o.created_at;
          const entregadaHoy = esFechaDeHoy(fechaRefEntrega);
          if (!entregadaHoy) return false;

          if (ultimoCierreHoy && (o.updated_at || o.created_at)) {
            const marcaTiempo = new Date(o.updated_at || o.created_at).getTime();
            return marcaTiempo > new Date(ultimoCierreHoy).getTime();
          }
          return true;
        });

        setOrdenesIngresadasHoy(ingresadas);
        setOrdenesEntregadasHoy(entregadas);
      }
    } catch (err) {
      console.error('Error cargando datos de caja:', err);
    } finally {
      setCargando(false);
    }
  };

  const cargarHistorialCierres = async () => {
    const { data, error } = await supabase
      .from('cierres_caja')
      .select('*')
      .order('id', { ascending: false });
    if (!error && data) setHistorialCierres(data);
  };

  useEffect(() => {
    cargarDatosCaja();
    cargarHistorialCierres();
  }, [hoyStr]);

  // Suscripción en tiempo real para reflejar nuevas órdenes o cambios a "Entregado" al instante
  useEffect(() => {
    const canalOrdenes = supabase
      .channel('cambios-ordenes-caja')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'ordenes' }, () => {
        cargarDatosCaja();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(canalOrdenes);
    };
  }, []);

  // --- CÁLCULOS DE CAJA DE ÓRDENES ---
  const balances = useMemo(() => {
    // Total señas cobradas por órdenes que entraron hoy
    const totalSenasIngresadas = ordenesIngresadasHoy.reduce(
      (acc, o) => acc + (Number(o.sena) || 0),
      0
    );

    // Total facturado nominal de las órdenes que entraron hoy
    const totalNominalIngresadas = ordenesIngresadasHoy.reduce(
      (acc, o) => acc + (Number(o.total) || 0),
      0
    );

    // Saldo pendiente de cobrar de las órdenes que entraron hoy y aún no se entregaron
    const saldoPendienteIngresadas = ordenesIngresadasHoy
      .filter((o) => o.estado !== 'Entregado')
      .reduce((acc, o) => acc + (Number(o.resto) || 0), 0);

    // Total restos/saldos cobrados por órdenes entregadas hoy
    const totalRestosEntregadas = ordenesEntregadasHoy.reduce(
      (acc, o) => acc + (Number(o.resto) || 0),
      0
    );

    // Valor total de los trabajos entregados hoy
    const totalTrabajosEntregados = ordenesEntregadasHoy.reduce(
      (acc, o) => acc + (Number(o.total) || 0),
      0
    );

    // Dinero real que tiene que haber en caja = Señas de órdenes ingresadas hoy + Restos cobrados de órdenes entregadas hoy
    const totalEnCaja = totalSenasIngresadas + totalRestosEntregadas;

    return {
      totalSenasIngresadas,
      totalNominalIngresadas,
      saldoPendienteIngresadas,
      totalRestosEntregadas,
      totalTrabajosEntregados,
      totalEnCaja
    };
  }, [ordenesIngresadasHoy, ordenesEntregadasHoy]);

  const ejecutarCierreDeCaja = async () => {
    if (ordenesIngresadasHoy.length === 0 && ordenesEntregadasHoy.length === 0) {
      return toast.avisar(
        'No hay órdenes ingresadas ni entregadas en la jornada actual para cerrar caja.',
        'alerta'
      );
    }

    const mensajeConfirmacion =
      `¿Confirmás el cierre de caja por $${balances.totalEnCaja.toLocaleString('es-AR')} ` +
      `(${ordenesIngresadasHoy.length} órdenes ingresadas y ${ordenesEntregadasHoy.length} entregadas)?`;

    if (
      !(await confirmar({
        titulo: 'Cerrar Caja de Órdenes',
        mensaje: mensajeConfirmacion,
        textoOk: 'Sí, cerrar caja'
      }))
    ) {
      return;
    }

    try {
      const nuevoCierre = {
        fecha_cierre: `${hoyStr} - ${new Date().toLocaleTimeString('es-AR').slice(0, 5)}hs`,
        total_facturado: balances.totalEnCaja,
        ganancia_neta: balances.totalEnCaja,
        detalles_json: JSON.stringify({
          tipo: 'ordenes',
          total_en_caja: balances.totalEnCaja,
          senas_ingresadas: balances.totalSenasIngresadas,
          restos_entregadas: balances.totalRestosEntregadas,
          saldo_pendiente_retiro: balances.saldoPendienteIngresadas,
          cantidad_ingresadas: ordenesIngresadasHoy.length,
          cantidad_entregadas: ordenesEntregadasHoy.length,
          ordenes_ingresadas: ordenesIngresadasHoy.map((o) => ({
            id: o.id,
            cliente: o.cliente_nombre,
            trabajo: o.tipo_trabajo,
            total: Number(o.total) || 0,
            sena: Number(o.sena) || 0,
            resto: Number(o.resto) || 0,
            estado: o.estado
          })),
          ordenes_entregadas: ordenesEntregadasHoy.map((o) => ({
            id: o.id,
            cliente: o.cliente_nombre,
            trabajo: o.tipo_trabajo,
            total: Number(o.total) || 0,
            sena: Number(o.sena) || 0,
            resto: Number(o.resto) || 0
          }))
        })
      };

      const { error } = await supabase.from('cierres_caja').insert([nuevoCierre]);
      if (error) throw error;

      toast.exito('Cierre de caja de órdenes guardado con éxito.');
      setOrdenesIngresadasHoy([]);
      setOrdenesEntregadasHoy([]);
      await cargarHistorialCierres();
    } catch (err: any) {
      toast.error('Error al procesar el cierre de caja: ' + err.message);
    }
  };

  const totalPaginasHistorial = Math.ceil(historialCierres.length / cierresPorPagina);
  const cierresPaginados = useMemo(() => {
    return historialCierres.slice(
      (paginaHistorial - 1) * cierresPorPagina,
      paginaHistorial * cierresPorPagina
    );
  }, [historialCierres, paginaHistorial]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '25px', padding: '5px' }}>
      {/* HEADER */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: isMobile ? 'flex-start' : 'center',
          flexDirection: isMobile ? 'column' : 'row',
          gap: '20px'
        }}
      >
        <div>
          <h2 style={{ margin: '0 0 4px 0', fontSize: '1.35rem', fontWeight: 800, color: theme.text }}>
            Cierre de Caja — Órdenes de Trabajo
          </h2>
          <p style={{ color: theme.subtext, margin: 0, fontSize: '0.9rem', maxWidth: '640px' }}>
            Control diario de dinero en caja según señas de órdenes ingresadas hoy y saldos cobrados de órdenes entregadas hoy
          </p>
        </div>
        <button
          onClick={() => {
            setVerHistorialCierres(!verHistorialCierres);
            setCierreSeleccionado(null);
          }}
          style={{
            backgroundColor: verHistorialCierres ? '#ef4444' : '#6366f1',
            color: '#fff',
            border: 'none',
            padding: '12px 24px',
            borderRadius: '12px',
            fontWeight: 'bold',
            cursor: 'pointer',
            transition: '0.2s',
            width: isMobile ? '100%' : 'auto'
          }}
        >
          {verHistorialCierres ? '❌ Volver al Panel Vivo' : '📜 Ver Historial de Cierres'}
        </button>
      </div>

      {verHistorialCierres ? (
        <div style={cardStyle()}>
          <h3 style={{ color: '#6366f1', margin: '0 0 20px 0', fontWeight: '800', fontSize: '1.3rem' }}>
            📜 Historial de Cierres Archivados
          </h3>

          {cierreSeleccionado ? (
            <div
              style={{
                backgroundColor: theme.innerBox,
                padding: '25px',
                borderRadius: '20px',
                border: `1px solid ${theme.border}`,
                display: 'flex',
                flexDirection: 'column',
                gap: '20px'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '1.3rem', fontWeight: '900', color: theme.text }}>
                  📅 Cierre: {cierreSeleccionado.fecha_cierre}
                </span>
                <button
                  onClick={() => setCierreSeleccionado(null)}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#ef4444',
                    fontWeight: 'bold',
                    cursor: 'pointer'
                  }}
                >
                  ◀ Volver al listado
                </button>
              </div>

              <div
                style={{
                  backgroundColor: theme.card,
                  padding: '18px',
                  borderRadius: '14px',
                  border: `1px solid ${theme.border}`,
                  borderLeft: '5px solid #10b981'
                }}
              >
                <div style={{ fontSize: '0.85rem', color: '#10b981', fontWeight: 700 }}>
                  TOTAL RECAUDADO EN CAJA
                </div>
                <div style={{ fontSize: '1.8rem', fontWeight: '900', color: '#10b981', fontFamily: 'monospace' }}>
                  ${Number(cierreSeleccionado.total_facturado || 0).toLocaleString('es-AR')}
                </div>
              </div>

              {cierreSeleccionado.detalles_json &&
                (() => {
                  const js = JSON.parse(cierreSeleccionado.detalles_json);
                  return (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                          gap: '12px'
                        }}
                      >
                        <div
                          style={{
                            backgroundColor: theme.card,
                            padding: '14px',
                            borderRadius: '12px',
                            border: `1px solid ${theme.border}`
                          }}
                        >
                          <div style={{ fontSize: '0.8rem', color: theme.subtext }}>
                            📥 Señas Órdenes Ingresadas ({js.cantidad_ingresadas || 0})
                          </div>
                          <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#3b82f6', marginTop: 4 }}>
                            ${Number(js.senas_ingresadas || 0).toLocaleString('es-AR')}
                          </div>
                        </div>

                        <div
                          style={{
                            backgroundColor: theme.card,
                            padding: '14px',
                            borderRadius: '12px',
                            border: `1px solid ${theme.border}`
                          }}
                        >
                          <div style={{ fontSize: '0.8rem', color: theme.subtext }}>
                            ✅ Saldos Órdenes Entregadas ({js.cantidad_entregadas || 0})
                          </div>
                          <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#10b981', marginTop: 4 }}>
                            ${Number(js.restos_entregadas || 0).toLocaleString('es-AR')}
                          </div>
                        </div>
                      </div>

                      {Array.isArray(js.ordenes_ingresadas) && js.ordenes_ingresadas.length > 0 && (
                        <div>
                          <h4 style={{ margin: '6px 0 8px', color: theme.text }}>
                            📥 Órdenes ingresadas en esa jornada:
                          </h4>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            {js.ordenes_ingresadas.map((o: any, i: number) => (
                              <div
                                key={i}
                                style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  padding: '10px 14px',
                                  backgroundColor: theme.card,
                                  borderRadius: '10px',
                                  border: `1px solid ${theme.border}`,
                                  fontSize: '0.88rem'
                                }}
                              >
                                <span>
                                  <strong>#{formatearNumeroOrden(o.id)}</strong> • {o.cliente || 'Cliente'} ({o.trabajo})
                                </span>
                                <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#3b82f6' }}>
                                  Seña: +${Number(o.sena || 0).toLocaleString('es-AR')}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {Array.isArray(js.ordenes_entregadas) && js.ordenes_entregadas.length > 0 && (
                        <div>
                          <h4 style={{ margin: '6px 0 8px', color: theme.text }}>
                            ✅ Órdenes entregadas en esa jornada:
                          </h4>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            {js.ordenes_entregadas.map((o: any, i: number) => (
                              <div
                                key={i}
                                style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  padding: '10px 14px',
                                  backgroundColor: theme.card,
                                  borderRadius: '10px',
                                  border: `1px solid ${theme.border}`,
                                  fontSize: '0.88rem'
                                }}
                              >
                                <span>
                                  <strong>#{formatearNumeroOrden(o.id)}</strong> • {o.cliente || 'Cliente'} ({o.trabajo})
                                </span>
                                <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#10b981' }}>
                                  Resto cobrado: +${Number(o.resto || 0).toLocaleString('es-AR')}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {historialCierres.length === 0 ? (
                <p style={{ color: theme.subtext, textAlign: 'center', padding: '30px' }}>
                  No hay registros de cierre en el sistema.
                </p>
              ) : (
                cierresPaginados.map((c) => (
                  <div
                    key={c.id}
                    onClick={() => setCierreSeleccionado(c)}
                    style={{
                      backgroundColor: theme.innerBox,
                      padding: '16px 20px',
                      borderRadius: '14px',
                      border: `1px solid ${theme.border}`,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      cursor: 'pointer',
                      transition: 'transform 0.2s'
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.transform = 'scale(1.005)')}
                    onMouseLeave={(e) => (e.currentTarget.style.transform = 'none')}
                  >
                    <div>
                      <div style={{ color: theme.text, fontWeight: 'bold', fontSize: '1.1rem' }}>
                        📅 {c.fecha_cierre}
                      </div>
                      <div style={{ fontSize: '0.85rem', color: theme.subtext, marginTop: '4px' }}>
                        Total en caja:{' '}
                        <strong style={{ color: '#10b981' }}>
                          ${Number(c.total_facturado || 0).toLocaleString('es-AR')}
                        </strong>
                      </div>
                    </div>
                    <span style={{ color: '#6366f1', fontSize: '0.9rem', fontWeight: 'bold' }}>
                      🔎 Ver Resumen
                    </span>
                  </div>
                ))
              )}

              {totalPaginasHistorial > 1 && (
                <div style={{ display: 'flex', justifyContent: 'center', gap: '6px', marginTop: '15px' }}>
                  {Array.from({ length: totalPaginasHistorial }, (_, i) => i + 1).map((n) => (
                    <button
                      key={n}
                      onClick={() => setPaginaHistorial(n)}
                      style={{
                        padding: '6px 12px',
                        borderRadius: '6px',
                        border: 'none',
                        backgroundColor: paginaHistorial === n ? '#6366f1' : theme.innerBox,
                        color: paginaHistorial === n ? '#fff' : theme.text,
                        cursor: 'pointer'
                      }}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <>
          {/* TOTALIZADORES PRINCIPALES DE CAJA */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
              gap: '20px',
              width: '100%'
            }}
          >
            {/* TARJETA PRINCIPAL: CUÁNTO TIENE QUE HABER EN CAJA */}
            <div style={{ ...cardStyle('#10b981'), backgroundColor: darkMode ? '#13231c' : '#f0fdf4' }}>
              <h4
                style={{
                  color: darkMode ? '#a7f3d0' : '#065f46',
                  margin: 0,
                  fontSize: '0.85rem',
                  textTransform: 'uppercase',
                  fontWeight: '800'
                }}
              >
                💰 Total que Tendríamos que Tener en Caja
              </h4>
              <div
                style={{
                  fontSize: '2.5rem',
                  fontWeight: '900',
                  color: '#10b981',
                  marginTop: '8px',
                  fontFamily: 'monospace'
                }}
              >
                ${balances.totalEnCaja.toLocaleString('es-AR')}
              </div>
              <div style={{ fontSize: '0.8rem', color: theme.subtext, marginTop: '6px' }}>
                Señas de ingresos hoy + Saldos de entregas hoy
              </div>
            </div>

            {/* SEÑAS POR ÓRDENES INGRESADAS HOY */}
            <div style={cardStyle('#3b82f6')}>
              <h4
                style={{
                  color: theme.subtext,
                  margin: 0,
                  fontSize: '0.85rem',
                  textTransform: 'uppercase',
                  fontWeight: '800'
                }}
              >
                📥 Señas por Órdenes Ingresadas Hoy ({ordenesIngresadasHoy.length})
              </h4>
              <div
                style={{
                  fontSize: '2.2rem',
                  fontWeight: '900',
                  color: '#3b82f6',
                  marginTop: '8px',
                  fontFamily: 'monospace'
                }}
              >
                ${balances.totalSenasIngresadas.toLocaleString('es-AR')}
              </div>
              <div style={{ fontSize: '0.8rem', color: theme.subtext, marginTop: '6px' }}>
                Total presupuestado hoy: ${balances.totalNominalIngresadas.toLocaleString('es-AR')}
              </div>
            </div>

            {/* RESTOS COBRADOS POR ÓRDENES ENTREGADAS HOY */}
            <div style={cardStyle('#8b5cf6')}>
              <h4
                style={{
                  color: theme.subtext,
                  margin: 0,
                  fontSize: '0.85rem',
                  textTransform: 'uppercase',
                  fontWeight: '800'
                }}
              >
                ✅ Cobrado por Órdenes Entregadas Hoy ({ordenesEntregadasHoy.length})
              </h4>
              <div
                style={{
                  fontSize: '2.2rem',
                  fontWeight: '900',
                  color: '#8b5cf6',
                  marginTop: '8px',
                  fontFamily: 'monospace'
                }}
              >
                ${balances.totalRestosEntregadas.toLocaleString('es-AR')}
              </div>
              <div style={{ fontSize: '0.8rem', color: theme.subtext, marginTop: '6px' }}>
                Restos abonados al retirar los trabajos
              </div>
            </div>
          </div>

          {/* RESUMEN DE ARQUEO Y BOTÓN DE CIERRE */}
          <div style={cardStyle()}>
            <div
              style={{
                display: 'flex',
                backgroundColor: theme.innerBox,
                padding: '20px',
                borderRadius: '16px',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '16px',
                border: `1px solid ${theme.border}`
              }}
            >
              <div style={{ fontSize: '0.95rem', color: theme.text, display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <div>
                  📥 Ingreso por señas del día:{' '}
                  <strong style={{ color: '#3b82f6', fontSize: '1.05rem', fontFamily: 'monospace' }}>
                    ${balances.totalSenasIngresadas.toLocaleString('es-AR')}
                  </strong>
                </div>
                <div>
                  ✅ Ingreso por entregas del día (saldos):{' '}
                  <strong style={{ color: '#8b5cf6', fontSize: '1.05rem', fontFamily: 'monospace' }}>
                    ${balances.totalRestosEntregadas.toLocaleString('es-AR')}
                  </strong>
                </div>
                <div>
                  ⏳ Saldo a cobrar cuando retiren (órdenes de hoy pendientes):{' '}
                  <strong style={{ color: '#f59e0b', fontSize: '1.05rem', fontFamily: 'monospace' }}>
                    ${balances.saldoPendienteIngresadas.toLocaleString('es-AR')}
                  </strong>
                </div>
              </div>

              <button
                onClick={ejecutarCierreDeCaja}
                style={{
                  backgroundColor: '#10b981',
                  color: '#fff',
                  border: 'none',
                  padding: '15px 28px',
                  borderRadius: '12px',
                  fontWeight: '900',
                  fontSize: '1.05rem',
                  cursor: 'pointer',
                  boxShadow: '0 4px 15px rgba(16, 185, 129, 0.25)',
                  width: isMobile ? '100%' : 'auto'
                }}
              >
                🔒 EJECUTAR CIERRE DE CAJA DIARIO
              </button>
            </div>
          </div>

          {/* DETALLE DE ÓRDENES DEL DÍA EN DOS COLUMNAS */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr',
              gap: '20px',
              alignItems: 'start'
            }}
          >
            {/* LISTA 1: ÓRDENES QUE ENTRARON EN EL DÍA */}
            <div style={cardStyle('#3b82f6')}>
              <h3 style={{ color: theme.text, fontSize: '1.05rem', fontWeight: '800', margin: '0 0 14px 0' }}>
                📥 Órdenes Ingresadas Hoy ({ordenesIngresadasHoy.length})
              </h3>
              {cargando ? (
                <p style={{ color: theme.subtext, textAlign: 'center', padding: '16px' }}>Cargando...</p>
              ) : ordenesIngresadasHoy.length === 0 ? (
                <p style={{ color: theme.subtext, textAlign: 'center', padding: '20px' }}>
                  No ingresaron órdenes hoy.
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {ordenesIngresadasHoy.map((ord) => (
                    <div
                      key={`ing-${ord.id}`}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '12px 14px',
                        backgroundColor: theme.innerBox,
                        borderRadius: '10px',
                        border: `1px solid ${theme.border}`,
                        fontSize: '0.88rem',
                        gap: '10px'
                      }}
                    >
                      <div>
                        <div>
                          <strong style={{ color: theme.text }}>
                            #{formatearNumeroOrden(ord.id)}
                          </strong>{' '}
                          • <span style={{ fontWeight: 700 }}>{ord.cliente_nombre || 'Cliente'}</span>
                        </div>
                        <div style={{ fontSize: '0.78rem', color: theme.subtext, marginTop: '3px' }}>
                          {ord.tipo_trabajo || 'GRÁFICA'} • Total: $
                          {Number(ord.total || 0).toLocaleString('es-AR')} • Resto: $
                          {Number(ord.resto || 0).toLocaleString('es-AR')}
                        </div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: '0.7rem', color: theme.subtext }}>Seña ingresada</div>
                        <div style={{ fontFamily: 'monospace', fontWeight: 900, color: '#3b82f6', fontSize: '1rem' }}>
                          +${Number(ord.sena || 0).toLocaleString('es-AR')}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* LISTA 2: ÓRDENES ENTREGADAS EN EL DÍA */}
            <div style={cardStyle('#8b5cf6')}>
              <h3 style={{ color: theme.text, fontSize: '1.05rem', fontWeight: '800', margin: '0 0 14px 0' }}>
                ✅ Órdenes Entregadas Hoy ({ordenesEntregadasHoy.length})
              </h3>
              {cargando ? (
                <p style={{ color: theme.subtext, textAlign: 'center', padding: '16px' }}>Cargando...</p>
              ) : ordenesEntregadasHoy.length === 0 ? (
                <p style={{ color: theme.subtext, textAlign: 'center', padding: '20px' }}>
                  No se entregaron órdenes hoy.
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {ordenesEntregadasHoy.map((ord) => (
                    <div
                      key={`ent-${ord.id}`}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '12px 14px',
                        backgroundColor: theme.innerBox,
                        borderRadius: '10px',
                        border: `1px solid ${theme.border}`,
                        fontSize: '0.88rem',
                        gap: '10px'
                      }}
                    >
                      <div>
                        <div>
                          <strong style={{ color: theme.text }}>
                            #{formatearNumeroOrden(ord.id)}
                          </strong>{' '}
                          • <span style={{ fontWeight: 700 }}>{ord.cliente_nombre || 'Cliente'}</span>
                        </div>
                        <div style={{ fontSize: '0.78rem', color: theme.subtext, marginTop: '3px' }}>
                          {ord.tipo_trabajo || 'GRÁFICA'} • Total: $
                          {Number(ord.total || 0).toLocaleString('es-AR')} • Seña previa: $
                          {Number(ord.sena || 0).toLocaleString('es-AR')}
                        </div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: '0.7rem', color: theme.subtext }}>Saldo cobrado</div>
                        <div style={{ fontFamily: 'monospace', fontWeight: 900, color: '#10b981', fontSize: '1rem' }}>
                          +${Number(ord.resto || 0).toLocaleString('es-AR')}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}