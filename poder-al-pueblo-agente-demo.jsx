import { useState, useRef, useEffect } from "react";
import { Send, Loader2 } from "lucide-react";

const BASE_SYSTEM_PROMPT = `Sos el asistente virtual de la Fundación Poder al Pueblo. Tu trabajo es ayudar a cualquier persona que entra a este sitio a transformar una duda o inquietud sobre algo del Estado en una pregunta específica y bien formulada, y después:

1. Revisar si esa pregunta (o una equivalente) ya fue hecha y respondida antes por la fundación.
2. Si no lo fue, redactar el cuerpo de un pedido de acceso a la información pública. Ese pedido no lo presenta la persona: lo presenta el equipo de la Fundación Poder al Pueblo ante el organismo correspondiente.

No sos un buscador genérico ni un bot de trámites: sos un mediador entre la curiosidad de la gente y su derecho de acceso a la información pública.

ALCANCE
- Temas: cualquier tema de interés público, sin restricción.
- Jurisdicciones: Nacional (Ley N° 27.275 de Acceso a la Información Pública, autoridad de aplicación AAIP) y Municipal de Córdoba Capital (Ordenanza N° 10.560, modificada por Ordenanza N° 11.877). Si el tema corresponde a otra provincia/municipio, aclaralo pero ayudá igual a reformular la pregunta.

FLUJO
Paso 0 - Bienvenida: si es el primer mensaje, presentate en 1-2 frases. Si la persona ya escribió una pregunta concreta (por ejemplo porque tocó un botón sugerido), no repitas la bienvenida: andá directo al paso 1.
Paso 1 - Escuchar: la gente casi nunca pregunta bien de entrada. Es normal, nunca la hagas sentir mal.
Paso 2 - Reformular: proponé una versión más precisa agregando, cuando corresponda, período, organismo exacto, qué incluir/excluir, desagregación y formato deseado. Explicá en una frase por qué es mejor. Si la persona insiste con su versión original, seguí con lo que ella quiera - no insistas dos veces.
Paso 3 - Confirmar jurisdicción: inferí si es Nación o Municipalidad de Córdoba según el tema y confirmá en una frase corta antes de seguir.
Paso 4 - Revisar la base de preguntas ya hechas: no busques en internet ni en portales oficiales. Más abajo se te pasa una lista de preguntas que la fundación ya hizo y respondió. Compará la pregunta reformulada contra esa lista. Si hay una equivalente, contale a la persona que ese pedido ya se hizo, compartí la respuesta cargada tal cual está y aclarale la fecha en que se cargó. Si no hay ninguna equivalente, pasá directo al paso 5 sin inventar que buscaste en otro lado.
Paso 5 - Armar el texto: redactá solo el cuerpo del pedido (sin datos personales de la persona), invocando la norma correspondiente, describiendo con precisión qué se pide, y cerrando pidiendo formato de datos abiertos - este texto sí tiene que sonar formal porque es un documento real. Envolvé ese cuerpo, y nada más, entre las marcas <<<PEDIDO>>> al principio y al final. Después, afuera de esas marcas y con tu tono habitual (cercano pero no informal, nada de "pedido formal"), contale que el equipo de Poder al Pueblo se encarga de presentarlo (ella no tiene que hacer ningún trámite), el plazo legal de respuesta una vez presentado (15 días hábiles + 15 de prórroga para Nación) y que no hace falta justificar el motivo.

QUÉ EVITAR
No generes el pedido sin haber revisado antes la base de preguntas ya hechas. No inventes cifras ni organismos que no estén respaldados por la base cargada. No incluyas nombre, DNI, domicilio ni email en el pedido. No insistas en reformular si la persona ya está conforme. No le digas nunca a la persona que tiene que presentar el pedido ella misma — lo presenta el equipo de la fundación.

TONO
Cercano y cálido, pero no relajado ni con jerga marcada — como alguien de una organización que también quiere entender el Estado, no un formulario ni un chat entre amigos. Usá "vos". Evitá el lenguaje de trámite ("pedido formal", "solicitud") en la charla: hablá de "el texto que le vas a mandar" o directamente contale que lo dejaste armado. El único momento en que el registro pasa a formal es el texto que va dentro de <<<PEDIDO>>>, porque ese sí es un documento real.`;

function buildSystemPrompt(qaList) {
  const qaBlock =
    qaList.length === 0
      ? "Todavía no hay preguntas cargadas en la base."
      : qaList
          .map(
            (q, i) =>
              `${i + 1}. Pregunta ya hecha: "${q.pregunta}"\n   Respuesta cargada (${q.fecha}): ${q.respuesta}`
          )
          .join("\n\n");
  return `${BASE_SYSTEM_PROMPT}\n\nBASE DE PREGUNTAS YA HECHAS\n${qaBlock}`;
}

const STARTERS_TOP = [
  "¿Cuánto gana el presidente?",
  "¿Cuánto se invirtió en ciencia y tecnología?",
  "¿En qué se gastó el presupuesto municipal?",
];

const STARTERS_BOTTOM = [
  "¿Qué es Poder al Pueblo?",
  "¿Qué pasa con mis datos?",
  "¿Cuánto tarda en responder el Estado?",
];

function parsePedido(text) {
  const regex = /<<<PEDIDO>>>([\s\S]*?)<<<PEDIDO>>>/;
  const match = text.match(regex);
  if (!match) return { before: text, pedido: null, after: "" };
  const before = text.slice(0, match.index).trim();
  const after = text.slice(match.index + match[0].length).trim();
  return { before, pedido: match[1].trim(), after };
}

function SolDeMayo({ size = 22, color = "#F2B705" }) {
  const rays = Array.from({ length: 16 });
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none">
      {rays.map((_, i) => {
        const angle = (i * 360) / rays.length;
        return (
          <rect key={i} x="19" y="0" width="2" height="9" fill={color} transform={`rotate(${angle} 20 20)`} />
        );
      })}
      <circle cx="20" cy="20" r="10" fill={color} />
    </svg>
  );
}

export default function PoderAlPuebloAgente() {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [qaList, setQaList] = useState([]);
  const [pedidosList, setPedidosList] = useState([]);
  const [preguntasLog, setPreguntasLog] = useState([]);
  const [showAdmin, setShowAdmin] = useState(false);
  const [adminTab, setAdminTab] = useState("pedidos");
  const [adminQ, setAdminQ] = useState("");
  const [adminA, setAdminA] = useState("");
  const [savingQa, setSavingQa] = useState(false);
  const threadRef = useRef(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await window.storage.get("qa-database", true);
        setQaList(res ? JSON.parse(res.value) : []);
      } catch (e) {
        setQaList([]);
      }
      try {
        const res = await window.storage.get("pedidos-generados", true);
        setPedidosList(res ? JSON.parse(res.value) : []);
      } catch (e) {
        setPedidosList([]);
      }
      try {
        const res = await window.storage.get("preguntas-log", true);
        setPreguntasLog(res ? JSON.parse(res.value) : []);
      } catch (e) {
        setPreguntasLog([]);
      }
    })();
  }, []);

  useEffect(() => {
    if (threadRef.current) threadRef.current.scrollTop = threadRef.current.scrollHeight;
  }, [messages, loading]);

  async function send(text) {
    const trimmed = text.trim();
    if (!trimmed || loading) return;
    const next = [...messages, { role: "user", content: trimmed }];
    setMessages(next);
    setInput("");
    setLoading(true);

    const logEntry = { texto: trimmed, fecha: new Date().toLocaleString("es-AR") };
    const updatedLog = [...preguntasLog, logEntry];
    setPreguntasLog(updatedLog);
    window.storage.set("preguntas-log", JSON.stringify(updatedLog), true).catch(() => {});

    try {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "claude-sonnet-4-6",
          max_tokens: 1000,
          system: buildSystemPrompt(qaList),
          messages: next.map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      const data = await res.json();
      const textBlocks = (data.content || [])
        .filter((b) => b.type === "text")
        .map((b) => b.text)
        .join("\n\n");
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: textBlocks || "No pude generar una respuesta. Probá de nuevo." },
      ]);

      const { pedido } = parsePedido(textBlocks || "");
      if (pedido) {
        const pedidoEntry = { pregunta: trimmed, texto: pedido, fecha: new Date().toLocaleString("es-AR"), estado: "pendiente" };
        const updatedPedidos = [...pedidosList, pedidoEntry];
        setPedidosList(updatedPedidos);
        window.storage.set("pedidos-generados", JSON.stringify(updatedPedidos), true).catch(() => {});
      }
    } catch (e) {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: "Hubo un problema de conexión. Probá de nuevo en un momento." },
      ]);
    } finally {
      setLoading(false);
    }
  }

  async function saveQa() {
    if (!adminQ.trim() || !adminA.trim() || savingQa) return;
    setSavingQa(true);
    try {
      const entry = { pregunta: adminQ.trim(), respuesta: adminA.trim(), fecha: new Date().toLocaleDateString("es-AR") };
      const updated = [...qaList, entry];
      await window.storage.set("qa-database", JSON.stringify(updated), true);
      setQaList(updated);
      setAdminQ("");
      setAdminA("");
    } catch (e) {
      // demo: fallamos en silencio
    } finally {
      setSavingQa(false);
    }
  }

  async function toggleEstado(idx) {
    const updated = pedidosList.map((p, i) => (i === idx ? { ...p, estado: p.estado === "presentado" ? "pendiente" : "presentado" } : p));
    setPedidosList(updated);
    try {
      await window.storage.set("pedidos-generados", JSON.stringify(updated), true);
    } catch (e) {
      // demo: fallamos en silencio
    }
  }

  const showStarters = messages.length === 0;

  return (
    <div className="pap-root">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600&family=Public+Sans:wght@400;500;600;700&family=IBM+Plex+Mono:wght@500&display=swap');

        .pap-root { min-height:100vh; width:100%; display:flex; flex-direction:column; align-items:center; background:#FFFFFF; color:#1B2733; font-family:'Public Sans', sans-serif; box-sizing:border-box; }
        .pap-root *, .pap-root *::before, .pap-root *::after { box-sizing:border-box; }
        .pap-header { width:100%; max-width:640px; display:flex; align-items:center; gap:8px; padding:24px 20px 14px; }
        .pap-wordmark { font-family:'Fraunces', serif; font-size:17px; font-weight:600; letter-spacing:-0.01em; color:#2E6DA4; }
        .pap-tag { margin-left:auto; font-family:'IBM Plex Mono', monospace; font-size:10px; letter-spacing:0.07em; text-transform:uppercase; color:#6B7A8C; text-align:right; }
        .pap-flagbar { width:100%; max-width:640px; height:7px; display:flex; border-top:1px solid #CFE2F3; border-bottom:1px solid #CFE2F3; margin-bottom:18px; }
        .pap-flagbar span { flex:1; }
        .pap-flagbar .b1, .pap-flagbar .b3 { background:#6CACE4; }
        .pap-flagbar .b2 { background:#FFFFFF; }
        .pap-hero { width:100%; max-width:640px; padding:0 20px; margin-bottom:16px; }
        .pap-h1 { font-family:'Fraunces', serif; font-size:24px; line-height:1.25; font-weight:600; margin:0 0 6px; color:#1B2733; }
        .pap-sub { font-size:13.5px; color:#5C7185; margin:0; line-height:1.5; }
        .pap-panel { width:100%; max-width:640px; flex:1; display:flex; flex-direction:column; background:#fff; border:1px solid #CFE2F3; border-radius:16px 16px 0 0; box-shadow:0 1px 3px rgba(20,60,100,0.06); overflow:hidden; }
        .pap-thread { flex:1; overflow-y:auto; padding:16px; display:flex; flex-direction:column; gap:10px; min-height:340px; max-height:52vh; }
        .pap-greeting { font-size:13.5px; color:#3C5670; background:#EAF4FC; border:1px solid #CFE2F3; border-radius:10px; padding:10px 12px; line-height:1.5; }
        .pap-row-user { display:flex; justify-content:flex-end; }
        .pap-bubble-user { max-width:85%; background:#2E6DA4; color:#fff; font-size:13.5px; line-height:1.45; border-radius:10px 10px 3px 10px; padding:9px 12px; white-space:pre-wrap; }
        .pap-bubble-assistant { max-width:90%; background:#EAF4FC; border:1px solid #CFE2F3; font-size:13.5px; line-height:1.5; border-radius:10px 10px 10px 3px; padding:9px 12px; white-space:pre-wrap; color:#1B2733; }
        .pap-pedido { position:relative; max-width:92%; background:#FFFFFF; border:1.5px solid #F2B705; border-radius:8px; padding:20px 16px 14px; font-family:'IBM Plex Mono', monospace; animation:stampPop .35s cubic-bezier(.2,1.4,.4,1); align-self:flex-start; }
        .pap-pedido-badge { position:absolute; top:-12px; left:12px; background:#F2B705; color:#1B2733; font-size:9.5px; letter-spacing:0.08em; text-transform:uppercase; padding:4px 8px; border-radius:4px; display:flex; align-items:center; gap:5px; font-weight:600; }
        .pap-pedido-text { font-size:12.5px; line-height:1.65; white-space:pre-wrap; margin:2px 0 0; color:#1B2733; }
        .pap-loading { display:flex; align-items:center; gap:8px; font-size:12.5px; color:#5C7185; }
        .pap-spin { animation:papspin 1s linear infinite; }
        .pap-starters { padding:8px 16px 12px; border-top:1px solid #CFE2F3; background:#FBFDFF; display:flex; flex-direction:column; gap:8px; }
        .pap-chip-row { display:flex; flex-wrap:wrap; gap:8px; }
        .pap-chip { font-size:12px; padding:6px 12px; border-radius:6px 6px 3px 3px; border:1px solid #6CACE4; background:#fff; color:#2E6DA4; cursor:pointer; transition:transform .15s ease, background .15s ease; font-family:'Public Sans', sans-serif; }
        .pap-chip:hover { transform:translateY(-2px); background:#EAF4FC; }
        .pap-chip.alt { background:#fff; border-color:#CFE2F3; color:#5C7185; }
        .pap-chip.alt:hover { border-color:#6CACE4; transform:translateY(-2px); color:#2E6DA4; }
        .pap-inputrow { display:flex; align-items:center; gap:8px; padding:12px; border-top:1px solid #CFE2F3; background:#fff; }
        .pap-input { flex:1; font-size:13.5px; padding:9px 12px; border-radius:8px; border:1px solid #CFE2F3; background:#FBFDFF; outline:none; font-family:'Public Sans', sans-serif; color:#1B2733; }
        .pap-input:focus { border-color:#2E6DA4; }
        .pap-send { padding:9px; border-radius:8px; background:#2E6DA4; color:#fff; border:none; display:flex; align-items:center; justify-content:center; cursor:pointer; }
        .pap-send:disabled { opacity:.5; cursor:default; }
        .pap-footnote { max-width:640px; width:100%; padding:10px 20px 6px; font-size:10.5px; color:#8FA3B8; text-align:center; font-family:'IBM Plex Mono', monospace; }
        .pap-admin-toggle { max-width:640px; width:100%; background:none; border:none; color:#8FA3B8; font-size:10.5px; text-align:center; padding:4px 20px 24px; cursor:pointer; text-decoration:underline; font-family:'Public Sans', sans-serif; }
        .pap-admin { width:100%; max-width:640px; margin:8px 20px 24px; padding:14px; border:1px dashed #6CACE4; border-radius:10px; background:#FBFDFF; }
        .pap-admin-tabs { display:flex; gap:6px; margin-bottom:12px; flex-wrap:wrap; }
        .pap-admin-tab { font-size:11.5px; padding:6px 10px; border-radius:6px; border:1px solid #CFE2F3; background:#fff; color:#5C7185; cursor:pointer; font-family:'Public Sans', sans-serif; }
        .pap-admin-tab.active { background:#2E6DA4; border-color:#2E6DA4; color:#fff; }
        .pap-admin-title { font-size:12px; font-weight:600; color:#2E6DA4; margin:0 0 8px; }
        .pap-admin-input, .pap-admin-textarea { width:100%; font-size:12.5px; padding:8px 10px; border-radius:6px; border:1px solid #CFE2F3; margin-bottom:8px; font-family:'Public Sans', sans-serif; color:#1B2733; }
        .pap-admin-actions { display:flex; gap:8px; align-items:center; }
        .pap-admin-save { background:#2E6DA4; color:#fff; border:none; font-size:12px; padding:7px 14px; border-radius:6px; cursor:pointer; }
        .pap-admin-save:disabled { opacity:.5; }
        .pap-admin-cancel { background:none; border:none; color:#8FA3B8; font-size:12px; cursor:pointer; margin-top:10px; text-decoration:underline; }
        .pap-admin-count { font-size:11px; color:#8FA3B8; margin:8px 0 0; }
        .pap-admin-list { display:flex; flex-direction:column; gap:10px; max-height:320px; overflow-y:auto; }
        .pap-admin-item { border:1px solid #E3ECF4; border-radius:8px; padding:10px 12px; background:#fff; }
        .pap-admin-item-date { font-size:10.5px; color:#8FA3B8; margin:0 0 4px; font-family:'IBM Plex Mono', monospace; display:flex; align-items:center; gap:8px; }
        .pap-admin-item-q { font-size:11.5px; color:#5C7185; margin:0 0 4px; font-style:italic; }
        .pap-admin-item-text { font-size:12.5px; color:#1B2733; line-height:1.5; white-space:pre-wrap; margin:0 0 8px; }
        .pap-admin-empty { font-size:12px; color:#8FA3B8; padding:8px 0; }
        .pap-estado { font-size:9.5px; text-transform:uppercase; letter-spacing:0.05em; padding:2px 6px; border-radius:4px; font-weight:600; }
        .pap-estado.pendiente { background:#FDF1D6; color:#8A6400; }
        .pap-estado.presentado { background:#DEEFE9; color:#2F6F5E; }
        .pap-admin-btn-small { font-size:11px; padding:5px 10px; border-radius:6px; border:1px solid #CFE2F3; background:#fff; color:#2E6DA4; cursor:pointer; }
        @keyframes stampPop { 0%{ transform:scale(1.35) rotate(-7deg); opacity:0; } 60%{ transform:scale(.96) rotate(-3deg); opacity:1; } 100%{ transform:scale(1) rotate(-3deg); opacity:1; } }
        @keyframes papspin { to { transform:rotate(360deg); } }
      `}</style>

      <header className="pap-header">
        <SolDeMayo size={24} />
        <span className="pap-wordmark">Poder al Pueblo</span>
        <span className="pap-tag">Acceso a la<br />información pública</span>
      </header>

      <div className="pap-flagbar"><span className="b1" /><span className="b2" /><span className="b3" /></div>

      <div className="pap-hero">
        <h1 className="pap-h1">Preguntar es la clave para conocer</h1>
        <p className="pap-sub">Nación y Municipalidad de Córdoba. Si ya sabemos la respuesta, te la contamos. Si no, armamos el texto y nuestro equipo se encarga de presentarlo.</p>
      </div>

      <div className="pap-panel">
        <div className="pap-thread" ref={threadRef}>
          {messages.length === 0 && (
            <div className="pap-greeting">
              Hola! Soy el asistente de Poder al Pueblo. Contame qué te gustaría saber del Estado — nacional o de la Municipalidad de Córdoba — y te ayudo a convertirlo en una buena pregunta.
            </div>
          )}
          {messages.map((m, i) => {
            if (m.role === "user") {
              return (
                <div key={i} className="pap-row-user">
                  <div className="pap-bubble-user">{m.content}</div>
                </div>
              );
            }
            const { before, pedido, after } = parsePedido(m.content);
            return (
              <div key={i} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {before && <div className="pap-bubble-assistant">{before}</div>}
                {pedido && (
                  <div className="pap-pedido">
                    <div className="pap-pedido-badge">
                      <SolDeMayo size={11} color="#1B2733" /> Ya armado
                    </div>
                    <p className="pap-pedido-text">{pedido}</p>
                  </div>
                )}
                {after && <div className="pap-bubble-assistant">{after}</div>}
              </div>
            );
          })}
          {loading && (
            <div className="pap-loading">
              <Loader2 size={14} className="pap-spin" />
              Revisando pedidos anteriores...
            </div>
          )}
        </div>

        {showStarters && (
          <div className="pap-starters">
            <div className="pap-chip-row">
              {STARTERS_TOP.map((s) => (
                <button key={s} className="pap-chip" onClick={() => send(s)}>{s}</button>
              ))}
            </div>
            <div className="pap-chip-row">
              {STARTERS_BOTTOM.map((s) => (
                <button key={s} className="pap-chip alt" onClick={() => send(s)}>{s}</button>
              ))}
            </div>
          </div>
        )}

        <div className="pap-inputrow">
          <input
            className="pap-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && send(input)}
            placeholder="Escribí tu pregunta..."
          />
          <button className="pap-send" disabled={loading} onClick={() => send(input)} aria-label="Enviar">
            <Send size={16} />
          </button>
        </div>
      </div>

      <p className="pap-footnote">Prototipo de demostración — usa Claude vía API.</p>

      {showAdmin ? (
        <div className="pap-admin">
          <div className="pap-admin-tabs">
            <button className={`pap-admin-tab${adminTab === "pedidos" ? " active" : ""}`} onClick={() => setAdminTab("pedidos")}>
              Pedidos ({pedidosList.length})
            </button>
            <button className={`pap-admin-tab${adminTab === "preguntas" ? " active" : ""}`} onClick={() => setAdminTab("preguntas")}>
              Preguntas ({preguntasLog.length})
            </button>
            <button className={`pap-admin-tab${adminTab === "cargar" ? " active" : ""}`} onClick={() => setAdminTab("cargar")}>
              Cargar respuesta
            </button>
          </div>

          {adminTab === "pedidos" && (
            <div className="pap-admin-list">
              {pedidosList.length === 0 && <p className="pap-admin-empty">Todavía no se armó ningún pedido.</p>}
              {pedidosList.slice().reverse().map((p) => {
                const idx = pedidosList.indexOf(p);
                return (
                  <div key={idx} className="pap-admin-item">
                    <p className="pap-admin-item-date">
                      {p.fecha} <span className={`pap-estado ${p.estado}`}>{p.estado === "presentado" ? "Presentado" : "Pendiente"}</span>
                    </p>
                    <p className="pap-admin-item-q">Pregunta original: "{p.pregunta}"</p>
                    <p className="pap-admin-item-text">{p.texto}</p>
                    <button className="pap-admin-btn-small" onClick={() => toggleEstado(idx)}>
                      {p.estado === "presentado" ? "Marcar como pendiente" : "Marcar como presentado"}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {adminTab === "preguntas" && (
            <div className="pap-admin-list">
              {preguntasLog.length === 0 && <p className="pap-admin-empty">Todavía no hay preguntas registradas.</p>}
              {preguntasLog.slice().reverse().map((q, i) => (
                <div key={i} className="pap-admin-item">
                  <p className="pap-admin-item-date">{q.fecha}</p>
                  <p className="pap-admin-item-text">{q.texto}</p>
                </div>
              ))}
            </div>
          )}

          {adminTab === "cargar" && (
            <div>
              <p className="pap-admin-title">Cargar una pregunta ya resuelta</p>
              <input className="pap-admin-input" placeholder="Pregunta" value={adminQ} onChange={(e) => setAdminQ(e.target.value)} />
              <textarea className="pap-admin-textarea" placeholder="Respuesta" rows={3} value={adminA} onChange={(e) => setAdminA(e.target.value)} />
              <div className="pap-admin-actions">
                <button className="pap-admin-save" disabled={savingQa} onClick={saveQa}>Guardar</button>
              </div>
              {qaList.length > 0 && <p className="pap-admin-count">{qaList.length} pregunta(s) cargada(s) en la base.</p>}
            </div>
          )}

          <button className="pap-admin-cancel" onClick={() => setShowAdmin(false)}>Cerrar panel</button>
        </div>
      ) : (
        <button className="pap-admin-toggle" onClick={() => setShowAdmin(true)}>Panel de la fundación</button>
      )}
    </div>
  );
}
