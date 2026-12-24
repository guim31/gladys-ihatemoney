# I Hate Money

Sus presupuestos compartidos de [I Hate Money](https://ihatemoney.org) en Gladys Assistant: quién debe
qué en cada proyecto, el total gastado, el último gasto, un desencadenante de escena con cada gasto
nuevo y acciones de escena que añaden un gasto o leen los saldos en voz alta.

Probada contra un servidor I Hate Money real, aún no con Gladys: se agradecen los comentarios.

Sin afiliación con el proyecto I Hate Money.

## Lo que obtiene

- Un **dispositivo por proyecto** (hasta tres): el saldo de cada participante (positivo: le deben
  dinero, negativo: debe), el total gastado, el último gasto (descripción, importe, pagador) y su
  importe solo.
- Un **widget de panel**: los participantes de un proyecto, en verde cuando les deben dinero y en rojo
  cuando deben, con el total gastado y el último gasto.
- Un **desencadenante de escena**: un gasto nuevo en un proyecto, con un filtro sobre quién lo pagó.
- Dos **acciones de escena**: añadir un gasto (pagado por un participante, para algunos o para todos),
  leer los saldos en una frase para enviar o leer en voz alta.

## Requisitos

- Gladys Assistant 5.1.0 o posterior.
- Un servidor I Hate Money accesible desde Gladys: su propio servidor (imagen Docker
  `ihatemoney/ihatemoney`, probada con la versión 7) o la instancia pública `https://ihatemoney.org`.
- Para cada proyecto: su identificador y su código privado, o un enlace de invitación.

## Configuración

### Encontrar el identificador y el código

- El **identificador** de un proyecto está en su dirección: en `https://ihatemoney.org/piso/`, es
  `piso`. Es también el nombre que se escribe para entrar en el proyecto.
- El **código privado** es la contraseña del proyecto, elegida al crearlo.
- Sin el código, también sirve un **enlace de invitación**: en el proyecto, **Invitar gente →
  Compartir enlace de invitación**, copie el enlace (de la forma `https://.../piso/join/WyJ...`) y
  péguelo en lugar del código. El identificador puede quedar vacío. El enlace deja de funcionar cuando
  cambia el código privado del proyecto.

El código y el enlace dan acceso completo al proyecto: guárdelos como una contraseña.

### Ajustes

- **Dirección del servidor**: la dirección de la interfaz web, puerto incluido, por ejemplo
  `http://192.168.1.20:8000` o `https://ihatemoney.org`. Sin `/api`.
- **Proyectos 1, 2 y 3**: el identificador y el código privado (o enlace de invitación) de cada
  proyecto. Los proyectos 2 y 3 son opcionales; todos están en el mismo servidor.
- **Intervalo de lectura**: 2, 5 (por defecto), 15 o 30 minutos. Cada lectura cuesta dos peticiones
  por proyecto.
- **Idioma de los nombres y frases**: nombres de las funciones (fijados al añadir un dispositivo) y
  frases enviadas a las escenas.

Guarde, pulse **Probar la conexión** y añada los proyectos desde la pestaña **Descubrir**.

## Dispositivos

| Función                     | Significado                                              |
| --------------------------- | -------------------------------------------------------- |
| _Nombre de un participante_ | Su saldo: positivo cuando le deben, negativo cuando debe |
| Total gastado               | Suma de los gastos del proyecto (sin los reembolsos)     |
| Último gasto                | Descripción, importe y pagador del último gasto creado   |
| Importe del último gasto    | Su importe, en la divisa del proyecto                    |

Todos los importes están en la divisa del proyecto. El euro, el dólar y la libra tienen su unidad en
Gladys; para otra divisa (o un proyecto sin divisa), su código se añade al nombre del dispositivo. Los
saldos son los que calcula I Hate Money, redondeados al céntimo. Un participante desactivado conserva su
función: aún puede deber o recibir dinero.

Un participante añadido más tarde al proyecto añade una función: Gladys propone entonces **Actualizar**
el dispositivo en la pestaña **Descubrir**.

## Widget de panel

Añada el widget **Saldos de I Hate Money** a un panel y elija el proyecto en sus ajustes (vacío: el
primer proyecto configurado que está añadido a Gladys). Muestra los participantes, los saldos más grandes primero (ocho como
máximo), el total gastado, el último gasto y la hora de la última lectura. El total y el último gasto
pueden ocultarse en los ajustes del widget.

## Desencadenantes de escena

**I Hate Money: nuevo gasto** se activa cuando se añade un gasto a un proyecto, en la lectura
siguiente (5 minutos por defecto). Filtros: el proyecto y el nombre del pagador (tal como está escrito
en I Hate Money). Información transmitida a la escena: descripción, importe, divisa, pagado por, para
quién, proyecto y una frase lista («Léo pagó «Pizza» en Piso: 36,90 €, para todos.»).

Los reembolsos no lo activan, ni los gastos añadidos por la acción de escena de esta integración (una
escena que añade un gasto con cada gasto nuevo entraría en bucle). Cuando una lectura encuentra más de
cinco gastos nuevos a la vez (una importación, una parada larga), solo los cinco más recientes lo
activan.

## Acciones de escena

- **I Hate Money: añadir un gasto**: el proyecto, una descripción, un importe (`12,50` o `12.50`), el
  pagador (nombre de un participante) y, si lo desea, los participantes a los que concierne, separados
  por comas (vacío: todos los participantes activos). I Hate Money reparte el gasto según el peso de
  los participantes, con la fecha de hoy, en la divisa del proyecto. Los nombres se reconocen sin
  distinguir mayúsculas, y sin acentos cuando ningún otro participante coincide. Resultado: una frase,
  el identificador del gasto y el importe.
- **I Hate Money: leer los saldos**: quién debe qué en un proyecto, o en todos los proyectos añadidos
  (campo vacío), en una frase.

Añadir un gasto siempre está permitido: es lo que hace cualquiera que tenga el código del proyecto. El
mismo gasto enviado dos veces en dos minutos (una escena lanzada dos veces) se rechaza. Cuando el
servidor no confirma un gasto (tiempo agotado, error del servidor), nunca se vuelve a enviar: compruebe
el proyecto antes de volver a intentarlo.

## Ejemplos de escenas

- Cuando se añade un gasto en «Piso», enviar su frase por Telegram.
- Cada domingo por la noche, leer los saldos y enviarlos al hogar.
- Desde un botón, añadir «Pan» por 4,20 pagado por usted, para todos.

## Privacidad y datos

La integración solo habla con el servidor cuya dirección usted indica, con el código privado o el
token del enlace de invitación. Gladys los guarda en su configuración; la integración nunca los escribe
en sus registros ni en disco. No se sigue ninguna redirección: las credenciales nunca salen hacia otra
dirección.

En `/data` guarda el mayor identificador de gasto visto en cada proyecto (para que un reinicio no
active nada dos veces) y los identificadores de los gastos añadidos por su acción de escena en la última
semana. Los registros contienen identificadores de gastos, números de proyecto («project 1») y tipos de
errores, nunca un identificador de proyecto, un nombre, un importe ni una descripción. El correo de
contacto del proyecto nunca se guarda.

## Solución de problemas

- **«rechaza el identificador o el código privado»**: compruebe ambos; I Hate Money no dice cuál es
  incorrecto. Un enlace de invitación deja de funcionar cuando cambia el código privado.
- **«no responde como un servidor I Hate Money»**: la dirección es incorrecta, tiene una ruta de más o
  redirige (por ejemplo de `http://` a `https://`): indique la dirección final.
- **«no responde»**: el servidor está parado o no es accesible desde Gladys; se conservan los últimos
  valores.
- **Falta un participante**: se unió después de añadir el dispositivo: use **Actualizar** en la pestaña
  **Descubrir**.
- **«está desactivado»**: I Hate Money rechaza un gasto pagado por o para un participante desactivado.

## Limitaciones

- Hasta tres proyectos, todos en el mismo servidor.
- Un gasto nuevo se ve en la lectura siguiente, no al instante (I Hate Money no avisa).
- El desencadenante solo concierne a los gastos nuevos: un gasto modificado o eliminado no activa nada
  (los saldos siguen en la lectura siguiente).
- La acción de escena añade un gasto en la divisa del proyecto, con la fecha de hoy; otras divisas,
  fechas y los reembolsos se introducen en I Hate Money.
- Probada contra un servidor I Hate Money real (versión 7, en Docker), aún no con Gladys: se agradecen
  los comentarios en el foro.
