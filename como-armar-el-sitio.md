# Cómo llevar esto a una página web real

## Lo que ya tenés armado

1. **agente-poder-al-pueblo-system-prompt.md** — el "cerebro" del agente: cómo escucha, cómo reformula, cuándo busca en la base de preguntas, cuándo arma el texto formal, y cómo habla. Esto es lo que hay que darle a Claude en cada conversación.
2. **poder-al-pueblo-agente-demo.jsx** — un prototipo que ya funciona: chat con sugerencias iniciales, el texto armado con diseño propio, y el Panel de la fundación (pedidos, registro de preguntas, carga de respuestas). Podés seguir probándolo y afinándolo acá mismo.

## Qué le falta para ser un sitio de verdad

Este prototipo corre *dentro de Claude* y usa herramientas propias de este entorno (el storage compartido, la llamada directa a la API). Para que viva en su propio dominio, alguien tiene que construir:

- **Un backend propio**: un servidor chico que reciba los mensajes del chat, llame a la API de Anthropic con este prompt, y devuelva la respuesta. La clave de la API tiene que vivir ahí, nunca en el código que ve el navegador de la gente.
- **Una base de datos real** (en vez del storage del artifact) para guardar los pedidos, el registro de preguntas y la base de respuestas cargadas.
- **Un login o clave para el Panel de la fundación**, para que esa parte no quede abierta a cualquiera que entre al sitio — ahora mismo cualquiera que use el prototipo puede abrirlo.
- **Hosting y dominio** para publicarlo (ej. Vercel, Netlify, o el hosting que ya tenga la fundación).

## Cómo conseguirlo

- **Contratar a un desarrollador o una agencia**, y darle estos dos archivos como punto de partida: el prompt define el comportamiento, el prototipo define el diseño y la lógica de pantalla.
- **Usar Claude Code**, la herramienta de programación de Anthropic, para construir el sitio completo (backend, base de datos y frontend) a partir de lo que ya armamos acá.

## Antes de lanzarlo

- Crear una cuenta en la API de Anthropic (console.anthropic.com) con un método de pago cargado — sin eso, nadie puede hacer las llamadas al modelo.
- Ir cargando preguntas y respuestas reales en la base (pestaña "Cargar respuesta") para que el agente ya tenga contenido útil desde el primer día, en vez de arrancar vacío.
