"use client";

import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from '../app/supabase';
import { crearTema } from '../lib/theme';
import { Cargando } from './ui/Piezas';
import { Icono } from './Icons';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer
} from "recharts";

type SerieDia = {
  clave: string;
  fecha: string;
  Total: number;
  Ganancia: number;
  BaseGanancia: number;
  SinDetalle: number;
  Ventas: number;
};

type MetricasOrdenesSemana = {
  entraronSemana: number;
  totalCotizadoSemana: number;
  entregadosSemana: number;
  gananciaEntregadosSemana: number;
  listosParaRetirar: number;
  saldoListosParaRetirar: number;
  pendientesOProduccion: number;
  saldoPendientes: number;
  totalTrabajosActivos: number;
};

type BalanceMensualNegocio = {
  nombreMes: string;
  ingresosVentasMes: number;
  gananciaVentasMes: number;
  ingresosOrdenesEntregadasMes: number;
  cantidadOrdenesEntregadasMes: number;
  ingresosTotalesMes: number;
  gananciaTotalMes: number;
  margenPorcentaje: number;
  senasCobradasActivas: number;
  saldoPorCobrarOrdenes: number;
  deudaCuentaCorriente: number;
  ticketPromedioOrden: number;
};

type MetricasType = {
  cajaHoy: number;
  gananciaHoy: number;
  baseGananciaHoy: number;
  ventasHoy: number;
  ventasHoySinDetalle: number;
  totalCalle: number;
  clientes: number;
  clientesConDeuda: number;
  totalProductos: number;
  productosConVariedades: number;
  totalVariedades: number;
  itemsVendibles: number;
  productosDisponibles: number;
  productosAgotados: number;
  valorInventarioCosto: number;
  pedidosPendientes: number;
  cajaSinCerrar: boolean;
  ordenesSemana: MetricasOrdenesSemana;
  balanceMensual: BalanceMensualNegocio;
  graficoSemana: SerieDia[];
  graficoMeses: SerieDia[];
};

const METRICAS_VACIAS: MetricasType = {
  cajaHoy: 0, gananciaHoy: 0, baseGananciaHoy: 0, ventasHoy: 0, ventasHoySinDetalle: 0,
  totalCalle: 0, clientes: 0, clientesConDeuda: 0,
  totalProductos: 0, productosConVariedades: 0, totalVariedades: 0, itemsVendibles: 0,
  productosDisponibles: 0, productosAgotados: 0, valorInventarioCosto: 0,
  pedidosPendientes: 0, cajaSinCerrar: false,
  ordenesSemana: {
    entraronSemana: 0,
    totalCotizadoSemana: 0,
    entregadosSemana: 0,
    gananciaEntregadosSemana: 0,
    listosParaRetirar: 0,
    saldoListosParaRetirar: 0,
    pendientesOProduccion: 0,
    saldoPendientes: 0,
    totalTrabajosActivos: 0,
  },
  balanceMensual: {
    nombreMes: '',
    ingresosVentasMes: 0,
    gananciaVentasMes: 0,
    ingresosOrdenesEntregadasMes: 0,
    cantidadOrdenesEntregadasMes: 0,
    ingresosTotalesMes: 0,
    gananciaTotalMes: 0,
    margenPorcentaje: 0,
    senasCobradasActivas: 0,
    saldoPorCobrarOrdenes: 0,
    deudaCuentaCorriente: 0,
    ticketPromedioOrden: 0,
  },
  graficoSemana: [],
  graficoMeses: []
};

function parsearFechaLocal(valor: any): Date | null {
  if (!valor) return null;
  if (valor instanceof Date) return isNaN(valor.getTime()) ? null : valor;

  const str = String(valor).trim();
  // Formato ISO YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
    const [anio, mes, dia] = str.slice(0, 10).split('-').map(Number);
    const d = new Date(anio, mes - 1, dia);
    return isNaN(d.getTime()) ? null : d;
  }
  // Formato DD/MM/YYYY
  const partes = str.split(/[\/\s,:]+/);
  if (partes.length >= 3 && partes[2].length === 4) {
    const d = new Date(Number(partes[2]), Number(partes[1]) - 1, Number(partes[0]));
    return isNaN(d.getTime()) ? null : d;
  }
  const fallback = new Date(str);
  return isNaN(fallback.getTime()) ? null : fallback;
}

function obtenerInicioSemanaLunes(referencia: Date): Date {
  const d = new Date(referencia.getFullYear(), referencia.getMonth(), referencia.getDate());
  const diaSemana = d.getDay(); // 0 = Domingo, 1 = Lunes ... 6 = Sábado
  const diffALunes = diaSemana === 0 ? -6 : 1 - diaSemana;
  d.setDate(d.getDate() + diffALunes);
  d.setHours(0, 0, 0, 0);
  return d;
}

export default function DashboardInicio({
  darkMode = true,
  onNavegar
}: { darkMode?: boolean; onNavegar?: (tab: string) => void }) {
  const [metricas, setMetricas] = useState<MetricasType>(METRICAS_VACIAS);
  const [cargando, setCargando] = useState(true);
  const [actualizado, setActualizado] = useState<Date | null>(null);
  const [refrescando, setRefrescando] = useState(false);

  // Estados de sucursales
  const [sucursales, setSucursales] = useState<{ id: number; nombre: string }[]>([]);
  const [sucursalFiltro, setSucursalFiltro] = useState<string>('TODAS');
  const [resumenPorSucursal, setResumenPorSucursal] = useState<any[]>([]);

  const theme = crearTema(darkMode);

  const cargarMetricasYBalances = async (silencioso = false) => {
    if (!silencioso) setCargando(true);
    try {
      // 0. Sucursales cargadas
      const { data: sucursalesData } = await supabase
        .from('sucursales')
        .select('id, nombre')
        .order('id', { ascending: true });
      const listaSuc = sucursalesData || [];
      setSucursales(listaSuc);

      // 1. Precios vivos + estado real de stock
      const { data: stockItems, count: conteoStock } = await supabase
        .from('stock')
        .select('nombre, precio_costo, precio_minorista, precio_mayorista, sin_stock, variedades', { count: 'exact' });

      const mapaPrecios = new Map<string, { costo: number; venta: number }>();
      let totalProductos = conteoStock ?? 0;
      let productosAgotados = 0;
      let productosConVariedades = 0;
      let totalVariedades = 0;
      let valorInventarioCosto = 0;

      if (stockItems) {
        totalProductos = conteoStock ?? stockItems.length;
        stockItems.forEach((item: any) => {
          if (item.nombre) {
            mapaPrecios.set(item.nombre.trim().toLowerCase(), {
              costo: Number(item.precio_costo) || 0,
              venta: Number(item.precio_minorista || item.precio_mayorista) || 0
            });
          }
          if (item.sin_stock) productosAgotados++;

          const variedades = Array.isArray(item.variedades) ? item.variedades : [];
          const conNombre = variedades.filter((v: any) => v && String(v.nombre || '').trim());
          if (conNombre.length > 0) {
            productosConVariedades++;
            totalVariedades += conNombre.length;
            conNombre.forEach((v: any) => {
              valorInventarioCosto += Number(v.precio_costo) || 0;
            });
          } else {
            valorInventarioCosto += Number(item.precio_costo) || 0;
          }
        });
      }

      const itemsVendibles = Math.max(0, totalProductos - productosConVariedades) + totalVariedades;

      // 2. Ventas completadas
      const { data: ventas } = await supabase
        .from('ventas')
        .select('*')
        .eq('estado', 'completada');

      const ventasValidas = ventas || [];
      const hoy = new Date();
      const inicioHoy = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate(), 0, 0, 0, 0);
      const inicioSemana = obtenerInicioSemanaLunes(hoy);
      const inicioMes = new Date(hoy.getFullYear(), hoy.getMonth(), 1, 0, 0, 0, 0);

      const esMismoDia = (a: Date, b: Date) =>
        a.getDate() === b.getDate() && a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear();

      const obtenerFechaVenta = (v: any) => {
        if (v.created_at) return new Date(v.created_at);
        if (v.id && !isNaN(Number(v.id)) && String(v.id).length > 10) return new Date(Number(v.id));
        return parsearFechaLocal(v.fecha);
      };

      const resumirVentas = (lista: any[]) => {
        let total = 0;
        let base = 0;
        let costo = 0;
        let sinDetalle = 0;
        let ventasSinDetalle = 0;

        lista.forEach((venta: any) => {
          const neto = Number(venta.total || 0);
          total += neto;

          if (Array.isArray(venta.items) && venta.items.length > 0) {
            let costoVenta = 0;
            venta.items.forEach((item: any) => {
              const clave = item.nombre ? item.nombre.trim().toLowerCase() : '';
              const costoUnitario = Number(item.precio_costo) || mapaPrecios.get(clave)?.costo || 0;
              costoVenta += costoUnitario * (Number(item.unidades || 1));
            });
            base += neto;
            costo += costoVenta;
          } else {
            sinDetalle += neto;
            ventasSinDetalle++;
          }
        });

        return { total, base, ganancia: Math.max(0, base - costo), sinDetalle, ventasSinDetalle, cantidad: lista.length };
      };

      const ventasDeHoy = ventasValidas.filter((v: any) => {
        const fv = obtenerFechaVenta(v);
        return fv && !isNaN(fv.getTime()) && esMismoDia(fv, hoy);
      });
      const resumenHoy = resumirVentas(ventasDeHoy);

      const ventasDelMes = ventasValidas.filter((v: any) => {
        const fv = obtenerFechaVenta(v);
        return fv && fv.getMonth() === hoy.getMonth() && fv.getFullYear() === hoy.getFullYear();
      });
      const resumenVentasMes = resumirVentas(ventasDelMes);

      // 3. Clientes (deuda en calle)
      const { data: clientes } = await supabase.from('clientes').select('saldo_cc');
      const totalCalle = clientes ? clientes.reduce((acc: number, c: any) => acc + (Number(c.saldo_cc) || 0), 0) : 0;
      const clientesConDeuda = clientes ? clientes.filter((c: any) => (Number(c.saldo_cc) || 0) > 0).length : 0;

      // 4. ÓRDENES DE TRABAJO (métricas semanales, estados, sucursales y balance mensual)
      const { data: ordenesData } = await supabase
        .from('ordenes')
        .select('id, fecha, created_at, total, sena, resto, estado, sucursal_origen_id, sucursal_produccion_id, sucursal_retiro_id');

      const ordenesCrudas = ordenesData || [];

      // Comparativa individual por sucursal para la vista consolidada
      const tablaSuc = listaSuc.map((suc) => {
        const ordsSuc = ordenesCrudas.filter(
          (o: any) =>
            Number(o.sucursal_origen_id) === Number(suc.id) ||
            Number(o.sucursal_produccion_id) === Number(suc.id) ||
            Number(o.sucursal_retiro_id) === Number(suc.id)
        );
        let semEntraron = 0;
        let semEntregados = 0;
        let semGanancia = 0;
        let porRetirar = 0;
        let pendientes = 0;
        let facturacionMes = 0;

        ordsSuc.forEach((o: any) => {
          const est = String(o.estado || 'Pendiente').trim().toLowerCase();
          const tot = Number(o.total) || 0;
          const f = parsearFechaLocal(o.fecha) || (o.created_at ? new Date(o.created_at) : null);
          const fSinHora = f ? new Date(f.getFullYear(), f.getMonth(), f.getDate()) : null;
          const esSem = fSinHora && fSinHora >= inicioSemana && fSinHora <= inicioHoy;
          const esMes = fSinHora && fSinHora >= inicioMes;

          if (esSem && est !== 'cancelado' && Number(o.sucursal_origen_id) === Number(suc.id)) {
            semEntraron++;
          }
          if (est === 'entregado' || est === 'completado') {
            if (esSem) {
              semEntregados++;
              semGanancia += tot;
            }
            if (esMes) facturacionMes += tot;
          } else if (est === 'listo para retirar') {
            porRetirar++;
          } else if (est !== 'cancelado') {
            pendientes++;
          }
        });

        return {
          id: suc.id,
          nombre: suc.nombre,
          semEntraron,
          semEntregados,
          semGanancia,
          porRetirar,
          pendientes,
          facturacionMes,
        };
      });
      setResumenPorSucursal(tablaSuc);

      // Si hay filtro de sucursal activo, filtramos las órdenes vinculadas a esa sucursal
      const todasLasOrdenes =
        sucursalFiltro === 'TODAS'
          ? ordenesCrudas
          : ordenesCrudas.filter(
              (o: any) =>
                Number(o.sucursal_origen_id) === Number(sucursalFiltro) ||
                Number(o.sucursal_produccion_id) === Number(sucursalFiltro) ||
                Number(o.sucursal_retiro_id) === Number(sucursalFiltro)
            );

      let entraronSemana = 0;
      let totalCotizadoSemana = 0;
      let entregadosSemana = 0;
      let gananciaEntregadosSemana = 0;

      let listosParaRetirar = 0;
      let saldoListosParaRetirar = 0;
      let pendientesOProduccion = 0;
      let saldoPendientes = 0;

      let ingresosOrdenesEntregadasMes = 0;
      let cantidadOrdenesEntregadasMes = 0;
      let senasCobradasActivas = 0;
      let saldoPorCobrarOrdenes = 0;

      todasLasOrdenes.forEach((o: any) => {
        const estadoNorm = String(o.estado || 'Pendiente').trim().toLowerCase();
        const totalOrd = Number(o.total) || 0;
        const senaOrd = Number(o.sena) || 0;
        const restoOrd = o.resto !== null && o.resto !== undefined
          ? Number(o.resto) || 0
          : Math.max(0, totalOrd - senaOrd);

        const fechaOrd = parsearFechaLocal(o.fecha) || (o.created_at ? new Date(o.created_at) : null);
        const fechaOrdSinHora = fechaOrd
          ? new Date(fechaOrd.getFullYear(), fechaOrd.getMonth(), fechaOrd.getDate())
          : null;

        const esEstaSemana = fechaOrdSinHora && fechaOrdSinHora >= inicioSemana && fechaOrdSinHora <= inicioHoy;
        const esEsteMes = fechaOrdSinHora && fechaOrdSinHora >= inicioMes;

        // Trabajos que entraron en la semana (excluyendo cancelados)
        if (esEstaSemana && estadoNorm !== 'cancelado') {
          entraronSemana++;
          totalCotizadoSemana += totalOrd;
        }

        // Trabajos entregados / completados
        if (estadoNorm === 'entregado' || estadoNorm === 'completado') {
          if (esEstaSemana) {
            entregadosSemana++;
            gananciaEntregadosSemana += totalOrd;
          }
          if (esEsteMes) {
            ingresosOrdenesEntregadasMes += totalOrd;
            cantidadOrdenesEntregadasMes++;
          }
        } else if (estadoNorm === 'listo para retirar') {
          listosParaRetirar++;
          saldoListosParaRetirar += restoOrd;
          senasCobradasActivas += senaOrd;
          saldoPorCobrarOrdenes += restoOrd;
        } else if (estadoNorm !== 'cancelado') {
          // Pendiente / En producción
          pendientesOProduccion++;
          saldoPendientes += restoOrd;
          senasCobradasActivas += senaOrd;
          saldoPorCobrarOrdenes += restoOrd;
        }
      });

      const pedidosPendientes = listosParaRetirar + pendientesOProduccion;

      // Balance mensual consolidado del negocio
      const nombresMesesLargos = [
        "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
        "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
      ];
      const ingresosVentasAplicadas = sucursalFiltro === 'TODAS' ? resumenVentasMes.total : 0;
      const gananciaVentasAplicadas = sucursalFiltro === 'TODAS' ? resumenVentasMes.ganancia : 0;

      const ingresosTotalesMes = ingresosVentasAplicadas + ingresosOrdenesEntregadasMes;
      const gananciaTotalMes = gananciaVentasAplicadas + ingresosOrdenesEntregadasMes;
      const margenPorcentaje = ingresosTotalesMes > 0
        ? Math.round((gananciaTotalMes / ingresosTotalesMes) * 100)
        : 0;
      const ticketPromedioOrden = cantidadOrdenesEntregadasMes > 0
        ? Math.round(ingresosOrdenesEntregadasMes / cantidadOrdenesEntregadasMes)
        : 0;

      // Cierre de caja
      const hoyStr = hoy.toLocaleDateString('es-AR');
      const { data: cierres } = await supabase
        .from('cierres_caja')
        .select('fecha_cierre')
        .ilike('fecha_cierre', `%${hoyStr}%`)
        .limit(1);
      const cajaSinCerrar = !cierres || cierres.length === 0;

      // 5. Gráfico semanal (últimos 7 días)
      const graficoSemana: SerieDia[] = [...Array(7)].map((_, i) => {
        const d = new Date();
        d.setDate(d.getDate() - (6 - i));
        const lista = ventasValidas.filter((v: any) => {
          const fv = obtenerFechaVenta(v);
          return fv && esMismoDia(fv, d);
        });
        const r = resumirVentas(lista);
        return {
          clave: d.toISOString().slice(0, 10),
          fecha: `${d.getDate()}/${d.getMonth() + 1}`,
          Total: r.total, Ganancia: r.ganancia, BaseGanancia: r.base,
          SinDetalle: r.sinDetalle, Ventas: r.cantidad
        };
      });

      // 6. Gráfico mensual (últimos 6 meses)
      const nombresMeses = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
      const graficoMeses: SerieDia[] = [...Array(6)].map((_, i) => {
        const d = new Date();
        d.setMonth(d.getMonth() - (5 - i));
        const lista = ventasValidas.filter((v: any) => {
          const fv = obtenerFechaVenta(v);
          return fv && fv.getMonth() === d.getMonth() && fv.getFullYear() === d.getFullYear();
        });
        const r = resumirVentas(lista);
        return {
          clave: `${d.getFullYear()}-${d.getMonth()}`,
          fecha: `${nombresMeses[d.getMonth()]} ${String(d.getFullYear()).slice(-2)}`,
          Total: r.total, Ganancia: r.ganancia, BaseGanancia: r.base,
          SinDetalle: r.sinDetalle, Ventas: r.cantidad
        };
      });

      setMetricas({
        cajaHoy: resumenHoy.total,
        gananciaHoy: resumenHoy.ganancia,
        baseGananciaHoy: resumenHoy.base,
        ventasHoy: resumenHoy.cantidad,
        ventasHoySinDetalle: resumenHoy.ventasSinDetalle,
        totalCalle, clientes: clientes ? clientes.length : 0, clientesConDeuda,
        totalProductos, productosConVariedades, totalVariedades, itemsVendibles,
        productosDisponibles: totalProductos - productosAgotados,
        productosAgotados, valorInventarioCosto,
        pedidosPendientes, cajaSinCerrar,
        ordenesSemana: {
          entraronSemana,
          totalCotizadoSemana,
          entregadosSemana,
          gananciaEntregadosSemana,
          listosParaRetirar,
          saldoListosParaRetirar,
          pendientesOProduccion,
          saldoPendientes,
          totalTrabajosActivos: listosParaRetirar + pendientesOProduccion,
        },
        balanceMensual: {
          nombreMes: `${nombresMesesLargos[hoy.getMonth()]} ${hoy.getFullYear()}`,
          ingresosVentasMes: ingresosVentasAplicadas,
          gananciaVentasMes: gananciaVentasAplicadas,
          ingresosOrdenesEntregadasMes,
          cantidadOrdenesEntregadasMes,
          ingresosTotalesMes,
          gananciaTotalMes,
          margenPorcentaje,
          senasCobradasActivas,
          saldoPorCobrarOrdenes,
          deudaCuentaCorriente: sucursalFiltro === 'TODAS' ? totalCalle : 0,
          ticketPromedioOrden,
        },
        graficoSemana,
        graficoMeses
      });
      setActualizado(new Date());
    } catch (error) {
      console.error("Error al estructurar las métricas avanzadas:", error);
    } finally {
      setCargando(false);
      setRefrescando(false);
    }
  };

  useEffect(() => {
    cargarMetricasYBalances();
  }, [sucursalFiltro]);

  // Tiempo real: ventas, órdenes y sucursales refrescan el dashboard automáticamente
  useEffect(() => {
    const canal = supabase
      .channel('realtime-dashboard-grafprint')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'ventas' }, () => cargarMetricasYBalances(true))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'ordenes' }, () => cargarMetricasYBalances(true))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'sucursales' }, () => cargarMetricasYBalances(true))
      .subscribe();
    return () => { supabase.removeChannel(canal); };
  }, [sucursalFiltro]);

  // ---------------------------------------------------------------------
  // Piezas visuales
  // ---------------------------------------------------------------------

  const pesos = (valor: number) => `$${Number(valor || 0).toLocaleString('es-AR')}`;

  const nombreSucursalActiva = useMemo(() => {
    if (sucursalFiltro === 'TODAS') return 'Todas las sucursales';
    const encontrada = sucursales.find((s) => String(s.id) === String(sucursalFiltro));
    return encontrada ? encontrada.nombre : 'Sucursal seleccionada';
  }, [sucursalFiltro, sucursales]);

  const tarjeta = (extra: React.CSSProperties = {}): React.CSSProperties => ({
    backgroundColor: theme.card,
    borderTopWidth: 1, borderTopStyle: 'solid', borderTopColor: theme.border,
    borderRightWidth: 1, borderRightStyle: 'solid', borderRightColor: theme.border,
    borderBottomWidth: 1, borderBottomStyle: 'solid', borderBottomColor: theme.border,
    borderLeftWidth: 1, borderLeftStyle: 'solid', borderLeftColor: theme.border,
    borderRadius: 18,
    padding: 18,
    boxShadow: theme.shadowCard,
    ...extra
  });

  const Kpi = ({
    etiqueta, valor, detalle, color, icono, onClick
  }: {
    etiqueta: string;
    valor: string;
    detalle?: string;
    color: string;
    icono?: React.ReactNode;
    onClick?: () => void;
  }) => (
    <div
      onClick={onClick}
      style={tarjeta({
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
        borderTopWidth: 3,
        borderTopColor: color,
        cursor: onClick ? 'pointer' : 'default'
      })}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        {icono && <span style={{ color }}>{icono}</span>}
        <span style={{ fontSize: '0.7rem', fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: theme.subtext }}>{etiqueta}</span>
      </div>
      <span style={{ fontSize: '1.65rem', fontWeight: 800, color: theme.text, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', lineHeight: 1.1 }}>
        {valor}
      </span>
      {detalle && <span style={{ fontSize: '0.78rem', color: theme.subtext }}>{detalle}</span>}
    </div>
  );

  const pendiente = (titulo: string, detalle: string, tab: string, color: string, Ico: any) => (
    <button
      key={`${tab}-${titulo}`}
      onClick={() => onNavegar?.(tab)}
      disabled={!onNavegar}
      style={{
        display: 'flex', alignItems: 'center', gap: 12, width: '100%', textAlign: 'left',
        padding: '13px 14px', borderRadius: 14, cursor: onNavegar ? 'pointer' : 'default',
        background: theme.innerBox, border: `1px solid ${theme.border}`, color: theme.text
      }}
    >
      <span style={{
        width: 34, height: 34, borderRadius: 10, flexShrink: 0, display: 'flex',
        alignItems: 'center', justifyContent: 'center', color, background: `${color}22`
      }}>
        <Ico size={17} />
      </span>
      <span style={{ minWidth: 0, flex: 1 }}>
        <span style={{ display: 'block', fontWeight: 700, fontSize: '0.88rem' }}>{titulo}</span>
        <span style={{ display: 'block', fontSize: '0.75rem', color: theme.subtext }}>{detalle}</span>
      </span>
    </button>
  );

  const coberturaHoy = metricas.cajaHoy > 0 ? Math.round((metricas.baseGananciaHoy / metricas.cajaHoy) * 100) : 100;

  const tareas = useMemo(() => [
    {
      activo: metricas.ordenesSemana.listosParaRetirar > 0,
      titulo: `${metricas.ordenesSemana.listosParaRetirar} orden(es) listas para retirar`,
      detalle: `Saldo pendiente al retirar: ${pesos(metricas.ordenesSemana.saldoListosParaRetirar)}`,
      tab: 'ordenes',
      color: theme.success,
      Ico: Icono.Confirmar
    },
    {
      activo: metricas.ordenesSemana.pendientesOProduccion > 0,
      titulo: `${metricas.ordenesSemana.pendientesOProduccion} trabajo(s) pendientes o en producción`,
      detalle: `Saldo restante de esos trabajos: ${pesos(metricas.ordenesSemana.saldoPendientes)}`,
      tab: 'ordenes',
      color: theme.warning,
      Ico: Icono.Pedidos
    },
    {
      activo: metricas.productosAgotados > 0,
      titulo: `${metricas.productosAgotados} producto(s) agotados`,
      detalle: 'No aparecen en la web ni en el catálogo',
      tab: 'stock',
      color: theme.danger,
      Ico: Icono.Inventario
    },
    {
      activo: metricas.clientesConDeuda > 0,
      titulo: `${metricas.clientesConDeuda} cliente(s) con deuda en cuenta corriente`,
      detalle: `Total a cobrar: ${pesos(metricas.totalCalle)}`,
      tab: 'clientes',
      color: theme.info,
      Ico: Icono.CuentaCorriente
    },
    {
      activo: metricas.cajaSinCerrar,
      titulo: 'La caja de hoy no está cerrada',
      detalle: 'Hacé el cierre antes de que termine el día',
      tab: 'caja',
      color: theme.accent,
      Ico: Icono.Caja
    }
  ].filter((t) => t.activo), [metricas, theme]);

  if (cargando) {
    return (
      <div style={{ width: '100%' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14, marginBottom: 18 }}>
          <Cargando filas={1} alto={110} darkMode={darkMode} />
          <Cargando filas={1} alto={110} darkMode={darkMode} />
          <Cargando filas={1} alto={110} darkMode={darkMode} />
          <Cargando filas={1} alto={110} darkMode={darkMode} />
        </div>
        <Cargando filas={4} alto={80} darkMode={darkMode} />
      </div>
    );
  }

  const graficoTooltip = {
    contentStyle: {
      backgroundColor: theme.card, borderRadius: 12,
      border: `1px solid ${theme.border}`, color: theme.text, fontSize: '0.8rem'
    },
    labelStyle: { color: theme.text, fontWeight: 700, marginBottom: 4 },
    formatter: (valor: any, nombre: any, item: any) => {
      const punto = item?.payload;
      if (nombre === 'Ganancia (detalle)') {
        const cobertura = punto?.BaseGanancia > 0 ? Math.round((punto.BaseGanancia / punto.Total) * 100) : 100;
        return [`${pesos(valor)} (cubre el ${cobertura}% de la caja)`, 'Ganancia (detalle)'];
      }
      return [pesos(valor), nombre];
    }
  };

  const ejeStyle = { fontSize: 11, fill: theme.subtext };

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 20 }}>

      {/* ---------- Encabezado con selector de sucursal ---------- */}
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.3rem', fontWeight: 800, color: theme.text }}>
            Resumen del negocio — GRAFPRINT ({nombreSucursalActiva})
          </h2>
          <p style={{ margin: '4px 0 0 0', fontSize: '0.85rem', color: theme.subtext }}>
            Métricas semanales de órdenes de trabajo, caja diaria y balance mensual
            {actualizado && <> · actualizado a las {actualizado.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}</>}
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <select
            value={sucursalFiltro}
            onChange={(e) => setSucursalFiltro(e.target.value)}
            style={{
              padding: '10px 14px',
              borderRadius: 11,
              border: `1px solid ${theme.border}`,
              background: theme.card,
              color: theme.text,
              fontWeight: 700,
              fontSize: '0.84rem',
              cursor: 'pointer',
              minHeight: 42
            }}
          >
            <option value="TODAS">🏢 Todas las sucursales (Consolidado)</option>
            {sucursales.map((s) => (
              <option key={s.id} value={String(s.id)}>
                📍 {s.nombre}
              </option>
            ))}
          </select>

          <button
            onClick={() => { setRefrescando(true); cargarMetricasYBalances(true); }}
            style={{
              display: 'flex', alignItems: 'center', gap: 8, padding: '10px 16px', borderRadius: 11,
              border: `1px solid ${theme.border}`, background: theme.card, color: theme.text,
              fontWeight: 700, fontSize: '0.84rem', cursor: 'pointer', minHeight: 42
            }}
          >
            <Icono.Refrescar size={15} />
            {refrescando ? 'Actualizando...' : 'Actualizar'}
          </button>
        </div>
      </div>

      {/* ---------- SECCIÓN 1: MÉTRICAS DE ÓRDENES DE TRABAJO DE LA SEMANA ---------- */}
      <div style={tarjeta({ display: 'flex', flexDirection: 'column', gap: 14 })}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: theme.text }}>
              Órdenes de Trabajo — Control Semanal y Estado Actual
            </h3>
            <p style={{ margin: '2px 0 0 0', fontSize: '0.78rem', color: theme.subtext }}>
              Seguimiento de trabajos ingresados esta semana (Lun a Dom), entregas y pendientes de retiro
            </p>
          </div>
          {onNavegar && (
            <button
              type="button"
              onClick={() => onNavegar('ordenes')}
              style={{
                padding: '8px 14px',
                borderRadius: 10,
                border: `1px solid ${theme.border}`,
                background: theme.innerBox,
                color: theme.text,
                fontWeight: 700,
                fontSize: '0.8rem',
                cursor: 'pointer'
              }}
            >
              Ver todas las órdenes →
            </button>
          )}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12 }}>
          <Kpi
            etiqueta="Entraron en la semana"
            valor={`${metricas.ordenesSemana.entraronSemana} trabajo(s)`}
            detalle={`Cotizado en la semana: ${pesos(metricas.ordenesSemana.totalCotizadoSemana)}`}
            color={theme.accent}
            icono={<Icono.Pedidos size={16} />}
            onClick={onNavegar ? () => onNavegar('ordenes') : undefined}
          />
          <Kpi
            etiqueta="Entregados (Semana)"
            valor={`${metricas.ordenesSemana.entregadosSemana} trabajo(s)`}
            detalle={`Ganancia semanal entregados: ${pesos(metricas.ordenesSemana.gananciaEntregadosSemana)}`}
            color={theme.success}
            icono={<Icono.Confirmar size={16} />}
            onClick={onNavegar ? () => onNavegar('ordenes') : undefined}
          />
          <Kpi
            etiqueta="Ganancia Entregados (Sem.)"
            valor={pesos(metricas.ordenesSemana.gananciaEntregadosSemana)}
            detalle={`Total facturado en ${metricas.ordenesSemana.entregadosSemana} orden(es) entregada(s)`}
            color={theme.info}
            icono={<Icono.Precio size={16} />}
            onClick={onNavegar ? () => onNavegar('ordenes') : undefined}
          />
          <Kpi
            etiqueta="Quedan por retirar"
            valor={`${metricas.ordenesSemana.listosParaRetirar} listo(s)`}
            detalle={`Resto a cobrar al retirar: ${pesos(metricas.ordenesSemana.saldoListosParaRetirar)}`}
            color={theme.mayorista}
            icono={<Icono.Inventario size={16} />}
            onClick={onNavegar ? () => onNavegar('ordenes') : undefined}
          />
          <Kpi
            etiqueta="Pendientes / Producción"
            valor={`${metricas.ordenesSemana.pendientesOProduccion} orden(es)`}
            detalle={`Saldo pendiente: ${pesos(metricas.ordenesSemana.saldoPendientes)}`}
            color={theme.warning}
            icono={<Icono.Info size={16} />}
            onClick={onNavegar ? () => onNavegar('ordenes') : undefined}
          />
        </div>
      </div>

      {/* ---------- COMPARATIVA POR SUCURSAL (VISTA CONSOLIDADA) ---------- */}
      {sucursalFiltro === 'TODAS' && resumenPorSucursal.length > 0 && (
        <div style={tarjeta({ display: 'flex', flexDirection: 'column', gap: 12 })}>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.02rem', fontWeight: 800, color: theme.text }}>
              Métricas por Sucursal (Semana y Mes)
            </h3>
            <p style={{ margin: '2px 0 0 0', fontSize: '0.78rem', color: theme.subtext }}>
              Hacé clic en una sucursal para filtrar todo el tablero por ese local
            </p>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
              <thead>
                <tr style={{ borderBottom: `1px solid ${theme.border}`, textAlign: 'left', color: theme.subtext }}>
                  <th style={{ padding: '10px 8px' }}>Sucursal</th>
                  <th style={{ padding: '10px 8px' }}>Entraron (Sem.)</th>
                  <th style={{ padding: '10px 8px' }}>Entregados (Sem.)</th>
                  <th style={{ padding: '10px 8px' }}>Ganancia Entreg. (Sem.)</th>
                  <th style={{ padding: '10px 8px' }}>Por Retirar</th>
                  <th style={{ padding: '10px 8px' }}>Pendientes</th>
                  <th style={{ padding: '10px 8px' }}>Órdenes del Mes</th>
                </tr>
              </thead>
              <tbody>
                {resumenPorSucursal.map((s) => (
                  <tr
                    key={s.id}
                    onClick={() => setSucursalFiltro(String(s.id))}
                    style={{ borderBottom: `1px solid ${theme.border}`, cursor: 'pointer' }}
                  >
                    <td style={{ padding: '10px 8px', fontWeight: 800, color: theme.text }}>📍 {s.nombre}</td>
                    <td style={{ padding: '10px 8px' }}>{s.semEntraron}</td>
                    <td style={{ padding: '10px 8px', color: theme.success, fontWeight: 700 }}>{s.semEntregados}</td>
                    <td style={{ padding: '10px 8px', fontWeight: 800, color: theme.info }}>{pesos(s.semGanancia)}</td>
                    <td style={{ padding: '10px 8px', color: theme.mayorista, fontWeight: 700 }}>{s.porRetirar}</td>
                    <td style={{ padding: '10px 8px', color: theme.warning, fontWeight: 700 }}>{s.pendientes}</td>
                    <td style={{ padding: '10px 8px', fontWeight: 800 }}>{pesos(s.facturacionMes)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ---------- SECCIÓN 2: BALANCE MENSUAL DEL NEGOCIO CON MÉTRICAS ---------- */}
      <div style={tarjeta({ display: 'flex', flexDirection: 'column', gap: 16 })}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: theme.text }}>
              Balance Mensual del Negocio ({metricas.balanceMensual.nombreMes})
            </h3>
            <p style={{ margin: '2px 0 0 0', fontSize: '0.78rem', color: theme.subtext }}>
              {sucursalFiltro === 'TODAS'
                ? 'Consolidado del mes en curso: Ventas de mostrador + Órdenes de trabajo entregadas + Saldos a cobrar'
                : `Balance mensual de órdenes de trabajo vinculadas a ${nombreSucursalActiva}`}
            </p>
          </div>
          <span style={{
            padding: '5px 12px',
            borderRadius: 999,
            background: `${theme.success}22`,
            color: theme.success,
            fontSize: '0.76rem',
            fontWeight: 800
          }}>
            Margen neto estimado: {metricas.balanceMensual.margenPorcentaje}%
          </span>
        </div>

        {/* Fila principal del balance mensual */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
          <Kpi
            etiqueta="Facturación Total del Mes"
            valor={pesos(metricas.balanceMensual.ingresosTotalesMes)}
            detalle={`Mostrador: ${pesos(metricas.balanceMensual.ingresosVentasMes)} · Órdenes: ${pesos(metricas.balanceMensual.ingresosOrdenesEntregadasMes)}`}
            color={theme.accent}
            icono={<Icono.Precio size={16} />}
          />
          <Kpi
            etiqueta="Ganancia Total del Mes"
            valor={pesos(metricas.balanceMensual.gananciaTotalMes)}
            detalle={`Ventas: ${pesos(metricas.balanceMensual.gananciaVentasMes)} + Órdenes entregadas: ${pesos(metricas.balanceMensual.ingresosOrdenesEntregadasMes)}`}
            color={theme.success}
            icono={<Icono.Grafico size={16} />}
          />
          <Kpi
            etiqueta="Por Cobrar (Órdenes + CC)"
            valor={pesos(metricas.balanceMensual.saldoPorCobrarOrdenes + metricas.balanceMensual.deudaCuentaCorriente)}
            detalle={`Resto órdenes activas: ${pesos(metricas.balanceMensual.saldoPorCobrarOrdenes)} · CC: ${pesos(metricas.balanceMensual.deudaCuentaCorriente)}`}
            color={theme.danger}
            icono={<Icono.CuentaCorriente size={16} />}
          />
          <Kpi
            etiqueta="Ticket Promedio Orden"
            valor={pesos(metricas.balanceMensual.ticketPromedioOrden)}
            detalle={`Sobre ${metricas.balanceMensual.cantidadOrdenesEntregadasMes} orden(es) entregada(s) en el mes`}
            color={theme.info}
            icono={<Icono.Pedidos size={16} />}
          />
        </div>

        {/* Sub-desglose detallado del mes */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
          gap: 10,
          padding: 14,
          borderRadius: 14,
          background: theme.innerBox
        }}>
          <div>
            <div style={{ fontSize: '0.67rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: theme.subtext }}>
              Ventas Mostrador (Mes)
            </div>
            <div style={{ fontSize: '1.1rem', fontWeight: 800, color: theme.text, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', marginTop: 2 }}>
              {pesos(metricas.balanceMensual.ingresosVentasMes)}
            </div>
          </div>

          <div>
            <div style={{ fontSize: '0.67rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: theme.subtext }}>
              Órdenes Entregadas (Mes)
            </div>
            <div style={{ fontSize: '1.1rem', fontWeight: 800, color: theme.success, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', marginTop: 2 }}>
              {pesos(metricas.balanceMensual.ingresosOrdenesEntregadasMes)} ({metricas.balanceMensual.cantidadOrdenesEntregadasMes})
            </div>
          </div>

          <div>
            <div style={{ fontSize: '0.67rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: theme.subtext }}>
              Señas Cobradas (En Curso)
            </div>
            <div style={{ fontSize: '1.1rem', fontWeight: 800, color: theme.info, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', marginTop: 2 }}>
              {pesos(metricas.balanceMensual.senasCobradasActivas)}
            </div>
          </div>

          <div>
            <div style={{ fontSize: '0.67rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: theme.subtext }}>
              Saldo Restante Órdenes
            </div>
            <div style={{ fontSize: '1.1rem', fontWeight: 800, color: theme.warning, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', marginTop: 2 }}>
              {pesos(metricas.balanceMensual.saldoPorCobrarOrdenes)}
            </div>
          </div>
        </div>
      </div>

      {/* ---------- SECCIÓN 3: INDICADORES DIARIOS ---------- */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
        <Kpi
          etiqueta="Caja de hoy"
          valor={pesos(metricas.cajaHoy)}
          detalle={`${metricas.ventasHoy} venta(s) del día`}
          color={theme.success}
          icono={<Icono.Precio size={16} />}
        />
        <Kpi
          etiqueta="Ganancia ventas hoy"
          valor={pesos(metricas.gananciaHoy)}
          detalle={metricas.ventasHoySinDetalle > 0
            ? `Cubre el ${coberturaHoy}% de la caja`
            : 'Calculada sobre el detalle de ítems'}
          color={theme.info}
          icono={<Icono.Grafico size={16} />}
        />
        <Kpi
          etiqueta="Cuenta corriente a cobrar"
          valor={pesos(metricas.totalCalle)}
          detalle={`${metricas.clientesConDeuda} de ${metricas.clientes} cliente(s)`}
          color={theme.danger}
          icono={<Icono.CuentaCorriente size={16} />}
        />
        <Kpi
          etiqueta="Artículos cargados"
          valor={metricas.itemsVendibles.toLocaleString('es-AR')}
          detalle={`${metricas.totalProductos.toLocaleString('es-AR')} productos · ${metricas.totalVariedades.toLocaleString('es-AR')} variedades`}
          color={theme.mayorista}
          icono={<Icono.Inventario size={16} />}
        />
      </div>

      {/* ---------- SECCIÓN 4: INVENTARIO + TAREAS ---------- */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16 }}>

        {/* Stock real */}
        <div style={tarjeta({ display: 'flex', flexDirection: 'column', gap: 14 })}>
          <div>
            <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: theme.text }}>Stock real de productos</h3>
            <p style={{ margin: '2px 0 0 0', fontSize: '0.78rem', color: theme.subtext }}>Lo que hay cargado hoy en el sistema</p>
          </div>

          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ fontSize: '2.4rem', fontWeight: 800, color: theme.text, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', lineHeight: 1 }}>
              {metricas.itemsVendibles.toLocaleString('es-AR')}
            </span>
            <span style={{ fontSize: '0.85rem', color: theme.subtext }}>
              artículos para vender
              {metricas.totalVariedades > 0 && (
                <> <strong style={{ color: theme.text }}>({metricas.totalVariedades.toLocaleString('es-AR')} son variedades)</strong></>
              )}
            </span>
          </div>

          <div style={{
            display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10,
            padding: 12, borderRadius: 12, background: theme.innerBox
          }}>
            <div>
              <div style={{ fontSize: '0.66rem', fontWeight: 800, letterSpacing: '0.05em', textTransform: 'uppercase', color: theme.subtext }}>Productos</div>
              <div style={{ fontSize: '1.05rem', fontWeight: 800, color: theme.text, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }}>
                {metricas.totalProductos.toLocaleString('es-AR')}
              </div>
            </div>
            <div>
              <div style={{ fontSize: '0.66rem', fontWeight: 800, letterSpacing: '0.05em', textTransform: 'uppercase', color: theme.subtext }}>Con variedades</div>
              <div style={{ fontSize: '1.05rem', fontWeight: 800, color: theme.text, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }}>
                {metricas.productosConVariedades.toLocaleString('es-AR')}
              </div>
            </div>
            <div>
              <div style={{ fontSize: '0.66rem', fontWeight: 800, letterSpacing: '0.05em', textTransform: 'uppercase', color: theme.subtext }}>Variedades</div>
              <div style={{ fontSize: '1.05rem', fontWeight: 800, color: theme.text, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }}>
                {metricas.totalVariedades.toLocaleString('es-AR')}
              </div>
            </div>
          </div>

          <div style={{ height: 10, borderRadius: 999, background: theme.innerBox, overflow: 'hidden', display: 'flex' }}>
            <div style={{ width: `${metricas.totalProductos ? (metricas.productosDisponibles / metricas.totalProductos) * 100 : 0}%`, background: theme.success }} />
            <div style={{ width: `${metricas.totalProductos ? (metricas.productosAgotados / metricas.totalProductos) * 100 : 0}%`, background: theme.danger }} />
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: '0.82rem', color: theme.subtext }}>
              <span style={{ width: 9, height: 9, borderRadius: 3, background: theme.success }} />
              <strong style={{ color: theme.text }}>{metricas.productosDisponibles.toLocaleString('es-AR')}</strong> disponibles
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: '0.82rem', color: theme.subtext }}>
              <span style={{ width: 9, height: 9, borderRadius: 3, background: theme.danger }} />
              <strong style={{ color: theme.text }}>{metricas.productosAgotados.toLocaleString('es-AR')}</strong> agotados
            </span>
          </div>

          <div style={{ borderTop: `1px solid ${theme.border}`, paddingTop: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.8rem', color: theme.subtext }}>Inversión cargada a costo</span>
            <strong style={{ fontSize: '1.05rem', color: theme.text, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }}>
              {pesos(metricas.valorInventarioCosto)}
            </strong>
          </div>
        </div>

        {/* Pendientes del día */}
        <div style={tarjeta({ display: 'flex', flexDirection: 'column', gap: 12 })}>
          <div>
            <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: theme.text }}>Qué hay que hacer hoy</h3>
            <p style={{ margin: '2px 0 0 0', fontSize: '0.78rem', color: theme.subtext }}>
              {tareas.length === 0 ? 'Todo al día' : `${tareas.length} pendiente(s)`}
            </p>
          </div>

          {tareas.length === 0 ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '18px 14px', borderRadius: 14, background: theme.innerBox, color: theme.success, fontWeight: 700 }}>
              <Icono.Confirmar size={20} />
              No hay nada pendiente. Todo en orden.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {tareas.map((t) => pendiente(t.titulo, t.detalle, t.tab, t.color, t.Ico))}
            </div>
          )}
        </div>
      </div>

      {/* ---------- SECCIÓN 5: GRÁFICOS ---------- */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(330px, 1fr))', gap: 16 }}>
        {[
          { titulo: 'Ventas últimos 7 días', datos: metricas.graficoSemana, clave: 'fecha' },
          { titulo: 'Ventas últimos 6 meses', datos: metricas.graficoMeses, clave: 'fecha' }
        ].map((g) => (
          <div key={g.titulo} style={tarjeta({ height: 340, display: 'flex', flexDirection: 'column' })}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 4 }}>
              <h3 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 800, color: theme.text }}>{g.titulo}</h3>
              <div style={{ display: 'flex', gap: 12, fontSize: '0.72rem', color: theme.subtext }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                  <span style={{ width: 9, height: 9, borderRadius: 2, background: theme.accent }} /> Caja
                </span>
                <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                  <span style={{ width: 9, height: 9, borderRadius: 2, background: theme.success }} /> Ganancia
                </span>
              </div>
            </div>

            <div style={{ flex: 1, minHeight: 0 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={g.datos} barGap={4} margin={{ top: 16, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={theme.border} vertical={false} />
                  <XAxis dataKey={g.clave} stroke={theme.subtext} tick={ejeStyle} tickLine={false} axisLine={{ stroke: theme.border }} />
                  <YAxis stroke={theme.subtext} tick={ejeStyle} tickLine={false} axisLine={false} width={58}
                    tickFormatter={(v: number) => `$${v >= 1000 ? `${Math.round(v / 1000)}k` : v}`} />
                  <Tooltip {...graficoTooltip} cursor={{ fill: theme.hover }} />
                  <Bar dataKey="Total" fill={theme.accent} radius={[6, 6, 0, 0]} name="Caja" maxBarSize={34} />
                  <Bar dataKey="Ganancia" fill={theme.success} radius={[6, 6, 0, 0]} name="Ganancia (detalle)" maxBarSize={34} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        ))}
      </div>

      {/* ---------- Nota de transparencia ---------- */}
      {metricas.ventasHoySinDetalle > 0 && (
        <div style={{
          display: 'flex', gap: 11, alignItems: 'flex-start', padding: '13px 15px', borderRadius: 14,
          background: theme.innerBox, border: `1px solid ${theme.border}`,
          fontSize: '0.82rem', color: theme.subtext, lineHeight: 1.5
        }}>
          <span style={{ color: theme.warning, flexShrink: 0 }}><Icono.Info size={17} /></span>
          <span>
            <strong style={{ color: theme.text }}>Cómo leer la ganancia:</strong> en ventas de mostrador se calcula sobre los ítems con detalle ({pesos(metricas.baseGananciaHoy)} de {pesos(metricas.cajaHoy)} hoy), mientras que en Órdenes de Trabajo se suma el total de los trabajos con estado <strong>Entregado</strong>.
          </span>
        </div>
      )}
    </div>
  );
}