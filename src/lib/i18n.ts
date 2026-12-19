import { useSettings } from './settingsStore';

export type Lang = 'English' | 'Español';

// Centralized translation dictionary. Add new keys here as more screens
// get translated — every screen should read from this file rather than
// hardcoding strings, so English/Spanish stay consistent everywhere.
const translations: Record<string, Record<Lang, string>> = {
  // Bottom tab bar
  churches: { English: 'Churches', Español: 'Iglesias' },
  events: { English: 'Events', Español: 'Eventos' },
  community: { English: 'Community', Español: 'Comunidad' },
  profile: { English: 'Profile', Español: 'Perfil' },

  // Common actions
  save: { English: 'Save', Español: 'Guardar' },
  cancel: { English: 'Cancel', Español: 'Cancelar' },
  done: { English: 'Done', Español: 'Listo' },
  edit: { English: 'Edit', Español: 'Editar' },
  delete: { English: 'Delete', Español: 'Eliminar' },
  share: { English: 'Share', Español: 'Compartir' },
  like: { English: 'Like', Español: 'Me gusta' },
  comment: { English: 'Comment', Español: 'Comentar' },
  reply: { English: 'Reply', Español: 'Responder' },
  connect: { English: 'Connect', Español: 'Conectar' },
  post: { English: 'Post', Español: 'Publicar' },
  search: { English: 'Search', Español: 'Buscar' },
  filter: { English: 'Filter', Español: 'Filtrar' },
  nearby: { English: 'Nearby', Español: 'Cerca de ti' },
  saved: { English: 'Saved', Español: 'Guardados' },
  attending: { English: 'Attending', Español: 'Asistiendo' },
  directions: { English: 'Directions', Español: 'Direcciones' },
  register: { English: 'Register', Español: 'Registrarse' },
  getTicket: { English: 'Get Ticket', Español: 'Obtener Boleto' },

  // Events
  createEvent: { English: 'Create Event', Español: 'Crear Evento' },
  myEvents: { English: 'My Events', Español: 'Mis Eventos' },
  earnings: { English: 'Earnings', Español: 'Ganancias' },
  eventDetails: { English: 'Event Details', Español: 'Detalles del Evento' },
  allEvents: { English: 'All Events', Español: 'Todos los Eventos' },

  // Profile
  editProfile: { English: 'Edit Profile', Español: 'Editar Perfil' },

  // Settings
  settings: { English: 'Settings', Español: 'Configuración' },
  appearance: { English: 'Appearance', Español: 'Apariencia' },
  language: { English: 'Language', Español: 'Idioma' },
  notifications: { English: 'Notifications', Español: 'Notificaciones' },
  notificationPreferences: { English: 'Notification Preferences', Español: 'Preferencias de Notificaciones' },
  locationSettings: { English: 'Location Settings', Español: 'Configuración de Ubicación' },
  privacySecurity: { English: 'Privacy & Security', Español: 'Privacidad y Seguridad' },
  twoFactorAuth: { English: 'Two-Factor Authentication', Español: 'Autenticación de Dos Factores' },
  helpSupport: { English: 'Help & Support', Español: 'Ayuda y Soporte' },
  faq: { English: 'FAQ', Español: 'Preguntas Frecuentes' },
  contactSupport: { English: 'Contact Support', Español: 'Contactar Soporte' },
  reportBug: { English: 'Report a Bug', Español: 'Reportar un Error' },
  rateApp: { English: 'Rate the App', Español: 'Calificar la App' },
  shareApp: { English: 'Share FourCircle', Español: 'Compartir FourCircle' },
  termsOfService: { English: 'Terms of Service', Español: 'Términos de Servicio' },
  findConnections: { English: 'Search for someone by name', Español: 'Busca a alguien por su nombre' },
  searchResults: { English: 'Search results', Español: 'Resultados' },
  noOneFound: { English: 'No one found by that name.', Español: 'No se encontró a nadie con ese nombre.' },
  privacyPolicy: { English: 'Privacy Policy', Español: 'Política de Privacidad' },
  aboutApp: { English: 'About FourCircle', Español: 'Acerca de FourCircle' },
  howItWorks: { English: 'How FourCircle works', Español: 'Cómo funciona FourCircle' },
  signOut: { English: 'Sign Out', Español: 'Cerrar Sesión' },
  details: { English: 'Details', Español: 'Detalles' },
  nearbyBadge: { English: 'NEARBY', Español: 'CERCA' },
  savedChurches: { English: 'Saved Churches', Español: 'Iglesias Guardadas' },
  nearbyChurches: { English: 'Nearby Churches', Español: 'Iglesias Cercanas' },
  allChurches: { English: 'All Churches', Español: 'Todas las Iglesias' },
  resultsFor: { English: 'Results for', Español: 'Resultados para' },
  list: { English: 'List', Español: 'Lista' },
  free: { English: 'Free', Español: 'Gratis' },
  attendingChecked: { English: '✓ Attending', Español: '✓ Asistiendo' },
  noSavedEvents: { English: 'No saved events', Español: 'No hay eventos guardados' },
  noEventsYet: { English: 'No events yet', Español: 'Aún no hay eventos' },
  noEventsFound: { English: 'No events found', Español: 'No se encontraron eventos' },
  tapHeartToSave: { English: 'Tap ♥ on any event to save it', Español: 'Toca ♥ en cualquier evento para guardarlo' },
  registerToSeeHere: { English: 'Register for an event to see it here', Español: 'Regístrate en un evento para verlo aquí' },
  tryAdjustingSearch: { English: 'Try adjusting your search or filters', Español: 'Intenta ajustar tu búsqueda o filtros' },
  freeAdmission: { English: 'Free Admission', Español: 'Entrada Gratuita' },
  location: { English: 'Location', Español: 'Ubicación' },
  aboutEvent: { English: 'About this Event', Español: 'Acerca de este Evento' },
  whatToExpect: { English: 'What to Expect', Español: 'Qué Esperar' },
  whoShouldAttend: { English: 'Who Should Attend', Español: 'Quién Debe Asistir' },
  additionalInfo: { English: 'Additional Information', Español: 'Información Adicional' },
  gettingThere: { English: 'Getting There', Español: 'Cómo Llegar' },
  joinUsFaithEvent: { English: 'Join us for this special faith event.', Español: 'Acompáñanos en este evento de fe especial.' },
  positionYourPhoto: { English: 'Position your photo', Español: 'Coloca tu foto' },
  dragToMovePinchToZoom: { English: 'Drag to move. Pinch to zoom.', Español: 'Arrastra para mover. Pellizca para ampliar.' },
  useThisPhoto: { English: 'Use this photo', Español: 'Usar esta foto' },
  postGone: { English: 'This post is no longer available', Español: 'Esta publicación ya no está disponible' },
  eventGone: { English: 'This event is no longer available', Español: 'Este evento ya no está disponible' },
  goBack: { English: 'Go back', Español: 'Volver' },
  calendar: { English: 'Calendar', Español: 'Calendario' },
  invite: { English: 'Invite', Español: 'Invitar' },
  inviteFriends: { English: 'Invite Friends', Español: 'Invitar Amigos' },
  newPost: { English: 'New Post', Español: 'Nueva Publicación' },
  messages: { English: 'Messages', Español: 'Mensajes' },
  email: { English: 'Email', Español: 'Correo' },
  moreOptions: { English: 'More Options', Español: 'Más Opciones' },
  sharedToCommunity: { English: 'Shared to Community', Español: 'Compartido en la Comunidad' },
  youreRegistered: { English: "You're Registered!", Español: '¡Estás Registrado!' },
  addPhotos: { English: 'Add Photos', Español: 'Añadir Fotos' },
  addChurchPhotos: { English: 'Add Church Photos', Español: 'Añadir Fotos de la Iglesia' },
  showChurchToCommunity: { English: 'Show your church to the community', Español: 'Muestra tu iglesia a la comunidad' },
  pending: { English: 'Pending', Español: 'Pendiente' },
  verified: { English: 'Verified', Español: 'Verificado' },
  notApproved: { English: 'Not approved', Español: 'No aprobado' },
  noReviewsYet: { English: 'No reviews yet', Español: 'Aún no hay reseñas' },
  about: { English: 'About', Español: 'Acerca de' },
  information: { English: 'Information', Español: 'Información' },
  address: { English: 'Address', Español: 'Dirección' },
  phone: { English: 'Phone', Español: 'Teléfono' },
  call: { English: 'Call', Español: 'Llamar' },
  website: { English: 'Website', Español: 'Sitio Web' },
  visit: { English: 'Visit', Español: 'Visitar' },
  serviceTimes: { English: 'Service Times', Español: 'Horarios de Servicio' },
  faithGallery: { English: 'Faith Gallery', Español: 'Galería de Fe' },
  addedToFaithGallery: { English: 'Added to Faith Gallery', Español: 'Añadido a la Galería de Fe' },
  posts: { English: 'Posts', Español: 'Publicaciones' },
  nothingSharedYet: { English: 'Nothing shared yet', Español: 'Nada compartido aún' },
  noActivityYet: { English: 'No activity yet', Español: 'Sin actividad aún' },
  attendingEvent: { English: 'Attending event', Español: 'Asistiendo al evento' },
  forYou: { English: 'For You', Español: 'Para Ti' },
  discover: { English: 'Discover', Español: 'Descubrir' },
  chooseNotifications: { English: "Choose which notifications you'd like to receive. Changes save automatically.", Español: 'Elige qué notificaciones deseas recibir. Los cambios se guardan automáticamente.' },
  notifLikes: { English: 'Likes', Español: 'Me gusta' },
  notifLikesDesc: { English: 'When someone likes your post', Español: 'Cuando alguien le da me gusta a tu publicación' },
  notifComments: { English: 'Comments', Español: 'Comentarios' },
  notifCommentsDesc: { English: 'When someone comments on your post', Español: 'Cuando alguien comenta tu publicación' },
  controlLocationUsage: { English: 'Control how FourCircle uses your location. Changes save automatically.', Español: 'Controla cómo FourCircle usa tu ubicación. Los cambios se guardan automáticamente.' },
  enableLocation: { English: 'Enable Location', Español: 'Habilitar Ubicación' },
  allowLocationAccess: { English: 'Allow FourCircle to access your location', Español: 'Permitir que FourCircle acceda a tu ubicación' },
  showChurchesNear: { English: 'Show churches near your location', Español: 'Mostrar iglesias cerca de tu ubicación' },
  nearbyEventsLabel: { English: 'Nearby Events', Español: 'Eventos Cercanos' },
  showEventsNear: { English: 'Show events happening near you', Español: 'Mostrar eventos que suceden cerca de ti' },
  locationNotifications: { English: 'Location Notifications', Español: 'Notificaciones de Ubicación' },
  notifyNearChurch: { English: 'Notify when near a saved church', Español: 'Notificar cuando esté cerca de una iglesia guardada' },
  privacy: { English: 'Privacy', Español: 'Privacidad' },
  announcement: { English: 'Announcement', Español: 'Anuncio' },
  ticketSaved: { English: 'Your ticket is saved in My Events', Español: 'Tu entrada está guardada en Mis Eventos' },
  ticketsSaved: { English: 'Your tickets are saved in My Events', Español: 'Tus entradas están guardadas en Mis Eventos' },
  blockedUsers: { English: 'Blocked Users', Español: 'Usuarios Bloqueados' },
  publicProfile: { English: 'Public Profile', Español: 'Perfil Público' },
  near: { English: 'Near', Español: 'Cerca de' },
  nearYou: { English: 'Near you', Español: 'Cerca de ti' },
  tapToUpload: { English: 'Tap to upload · 16:9', Español: 'Toca para subir · 16:9' },
  addTimeActivityAbove: { English: 'Add a time + activity above', Español: 'Agrega una hora y una actividad arriba' },
  fillChurchInfo: {
    English: 'Fill in your church information. All fields marked * are required.',
    Español: 'Completa la información de tu iglesia. Todos los campos marcados con * son obligatorios.' },
  churchVerificationNote: {
    English: 'All church accounts go through a verification process. FourCircle reviews submissions within 3–5 business days.',
    Español: 'Todas las cuentas de iglesia pasan por un proceso de verificación. FourCircle revisa las solicitudes en un plazo de 3 a 5 días hábiles.' },
  eventNotAvailableToRegister: {
    English: 'This event is not available to register for. It may be a sample event, or it may not have finished uploading.',
    Español: 'Este evento no está disponible para registrarse. Puede ser un evento de muestra o puede que aún no haya terminado de subirse.' },
  isNowLive: { English: 'is now live.', Español: 'ya está publicado.' },

  // ── Legal text ──────────────────────────────────────────────────────────
  // Long enough to be worth naming rather than looking up by its English.
  // The app offers itself in Spanish; its terms and its privacy policy are
  // not the two screens where it should stop.

  termsTitle: {
    English: 'Terms of Service',
    Español: 'Términos de Servicio' },
  legalLastUpdated: {
    English: 'Last updated: June 2026',
    Español: 'Última actualización: junio de 2026' },
  termsH1: {
    English: '1. Acceptance of Terms',
    Español: '1. Aceptación de los Términos' },
  termsP1: {
    English: 'By creating an account or using FourCircle ("the App"), you agree to these Terms of Service. If you do not agree, please do not use the App.',
    Español: 'Al crear una cuenta o usar FourCircle ("la App"), aceptas estos Términos de Servicio. Si no estás de acuerdo, por favor no uses la App.' },
  termsH2: {
    English: '2. Who Can Use FourCircle',
    Español: '2. Quién Puede Usar FourCircle' },
  termsP2: {
    English: 'You must be at least 13 years old to create an account. Church accounts must be created by an authorized representative of that church or ministry.',
    Español: 'Debes tener al menos 13 años para crear una cuenta. Las cuentas de iglesia deben ser creadas por un representante autorizado de esa iglesia o ministerio.' },
  termsH3: {
    English: '3. Your Account',
    Español: '3. Tu Cuenta' },
  termsP3: {
    English: 'You are responsible for the accuracy of the information you provide and for keeping your account credentials secure. You agree to provide truthful information when registering a church or personal profile.',
    Español: 'Eres responsable de la exactitud de la información que proporcionas y de mantener seguras las credenciales de tu cuenta. Aceptas proporcionar información veraz al registrar una iglesia o un perfil personal.' },
  termsH4: {
    English: '4. User Content',
    Español: '4. Contenido del Usuario' },
  termsP4: {
    English: 'You retain ownership of content you post (including text, photos, and comments). By posting, you grant FourCircle a license to display that content within the App. You are solely responsible for what you post and agree not to post content that is unlawful, harassing, hateful, or that infringes on others\' rights.',
    Español: 'Conservas la propiedad del contenido que publicas (incluidos textos, fotos y comentarios). Al publicar, otorgas a FourCircle una licencia para mostrar ese contenido dentro de la App. Eres el único responsable de lo que publicas y aceptas no publicar contenido ilegal, acosador, de odio o que infrinja los derechos de otros.' },
  termsH5: {
    English: '5. Community Conduct',
    Español: '5. Conducta en la Comunidad' },
  termsP5: {
    English: 'FourCircle is a community built on respect and faith. We do not tolerate harassment, hate speech, spam, or impersonation. Reported content will be reviewed, and accounts that violate these standards may be suspended or removed.',
    Español: 'FourCircle es una comunidad basada en el respeto y la fe. No toleramos el acoso, el discurso de odio, el spam ni la suplantación de identidad. El contenido reportado será revisado, y las cuentas que violen estas normas podrán ser suspendidas o eliminadas.' },
  termsH6: {
    English: '6. Events & Payments',
    Español: '6. Eventos y Pagos' },
  termsP6: {
    English: 'FourCircle facilitates event registration and ticket purchases through Stripe. A service fee (currently 2% of the ticket price plus $0.80 per ticket) and a card processing fee apply to paid ticket transactions. Both are added at checkout and paid by the buyer, and both are shown separately before payment. Free events carry no fees. On a refunded ticket the service fee is returned with the ticket price; the card processing fee is not, because the card network does not return it. Refunds, cancellations, and event changes are managed by the event organizer (church or individual host), not by FourCircle. We are not responsible for events hosted by third parties.',
    Español: 'FourCircle facilita el registro a eventos y la compra de boletos a través de Stripe. Se aplica una tarifa de servicio (actualmente el 2% del precio del boleto más $0.80 por boleto) y una tarifa de procesamiento de tarjeta a las transacciones de boletos pagados. Ambas se agregan al finalizar la compra, las paga el comprador y se muestran por separado antes del pago. Los eventos gratuitos no tienen tarifas. Cuando se reembolsa un boleto, la tarifa de servicio se devuelve junto con el precio del boleto; la tarifa de procesamiento de la tarjeta no, porque la red de tarjetas no la devuelve. Los reembolsos, las cancelaciones y los cambios de evento los gestiona el organizador del evento (la iglesia o el anfitrión individual), no FourCircle. No somos responsables de los eventos organizados por terceros.' },
  termsH7: {
    English: '7. Church Profiles',
    Español: '7. Perfiles de Iglesias' },
  termsP7: {
    English: 'Church accounts are responsible for the accuracy of their listing, service times, and event information. FourCircle does not verify denominational claims or doctrine and is not responsible for the content or conduct of any listed church.',
    Español: 'Las cuentas de iglesia son responsables de la exactitud de su ficha, sus horarios de servicio y la información de sus eventos. FourCircle no verifica las afirmaciones denominacionales ni la doctrina, y no es responsable del contenido ni de la conducta de ninguna iglesia listada.' },
  termsH8: {
    English: '8. Location Information',
    Español: '8. Información de Ubicación' },
  termsP8: {
    English: 'The App may request access to your device\'s location to show nearby churches and events. You can control this through your device settings at any time. Declining location access may limit certain features.',
    Español: 'La App puede solicitar acceso a la ubicación de tu dispositivo para mostrar iglesias y eventos cercanos. Puedes controlarlo desde la configuración de tu dispositivo en cualquier momento. Rechazar el acceso a la ubicación puede limitar ciertas funciones.' },
  termsH9: {
    English: '9. Termination',
    Español: '9. Cancelación de la Cuenta' },
  termsP9: {
    English: 'We may suspend or terminate your account if you violate these Terms or engage in conduct harmful to the community. You may delete your account at any time through Settings.',
    Español: 'Podemos suspender o cancelar tu cuenta si incumples estos Términos o realizas conductas dañinas para la comunidad. Puedes eliminar tu cuenta en cualquier momento desde Configuración.' },
  termsH10: {
    English: '10. Disclaimer',
    Español: '10. Descargo de Responsabilidad' },
  termsP10: {
    English: 'FourCircle is provided "as is." We do not guarantee the accuracy of church listings, event details, or user-submitted content. We are not liable for interactions, transactions, or relationships formed through the App.',
    Español: 'FourCircle se ofrece "tal cual". No garantizamos la exactitud de las fichas de iglesias, los detalles de los eventos ni el contenido enviado por los usuarios. No somos responsables de las interacciones, transacciones o relaciones que surjan a través de la App.' },
  termsH11: {
    English: '11. Changes to These Terms',
    Español: '11. Cambios a Estos Términos' },
  termsP11: {
    English: 'We may update these Terms from time to time. Continued use of the App after changes take effect constitutes acceptance of the revised Terms.',
    Español: 'Podemos actualizar estos Términos de vez en cuando. El uso continuado de la App después de que los cambios entren en vigor constituye la aceptación de los Términos revisados.' },
  termsH12: {
    English: '12. Contact Us',
    Español: '12. Contáctanos' },
  termsP12: {
    English: 'Questions about these Terms can be sent to support@fourcircle.app.',
    Español: 'Las preguntas sobre estos Términos pueden enviarse a support@fourcircle.app.' },
  privacyTitle: {
    English: 'Privacy Policy',
    Español: 'Política de Privacidad' },
  privacyH1: {
    English: '1. Information We Collect',
    Español: '1. Información que Recopilamos' },
  privacyP1: {
    English: 'We collect information you provide directly, such as your name, email, profile photo, bio, and church affiliation. We also collect content you create, including posts, comments, and event registrations.',
    Español: 'Recopilamos la información que proporcionas directamente, como tu nombre, correo electrónico, foto de perfil, biografía y afiliación a una iglesia. También recopilamos el contenido que creas, incluidas publicaciones, comentarios y registros a eventos.' },
  privacyH2: {
    English: '2. Location Information',
    Español: '2. Información de Ubicación' },
  privacyP2: {
    English: 'With your permission, we collect precise location data from your device (GPS) to show nearby churches and events. You can disable location access at any time in your device settings; doing so may limit some features like "Nearby Churches."',
    Español: 'Con tu permiso, recopilamos datos de ubicación precisos de tu dispositivo (GPS) para mostrar iglesias y eventos cercanos. Puedes desactivar el acceso a la ubicación en cualquier momento desde la configuración de tu dispositivo; hacerlo puede limitar algunas funciones como "Iglesias Cercanas".' },
  privacyH3: {
    English: '3. Payment Information',
    Español: '3. Información de Pago' },
  privacyP3: {
    English: 'When you purchase event tickets, payment is processed securely through Stripe. FourCircle does not store your full credit card number. Stripe\'s own privacy practices govern how your payment data is handled; see stripe.com/privacy for details.',
    Español: 'Cuando compras boletos para eventos, el pago se procesa de forma segura a través de Stripe. FourCircle no almacena el número completo de tu tarjeta de crédito. Las propias prácticas de privacidad de Stripe rigen cómo se maneja tu información de pago; consulta stripe.com/privacy para más detalles.' },
  privacyH4: {
    English: '4. How We Use Your Information',
    Español: '4. Cómo Usamos Tu Información' },
  privacyP4: {
    English: 'We use your information to operate the App, including displaying your profile and posts to other users, processing event registrations and payments, sending notifications you\'ve opted into, and improving the App\'s features.',
    Español: 'Usamos tu información para operar la App, lo que incluye mostrar tu perfil y tus publicaciones a otros usuarios, procesar registros y pagos de eventos, enviar las notificaciones que hayas aceptado y mejorar las funciones de la App.' },
  privacyH5: {
    English: '5. What Other Users Can See',
    Español: '5. Lo Que Otros Usuarios Pueden Ver' },
  privacyP5: {
    English: 'Your name, profile photo, bio, and posts marked "Public" are visible to other users. Posts marked "Connections" are visible only to people you\'re connected with. Your exact location is never shown to other users — only the city-level area you choose to display, if any.',
    Español: 'Tu nombre, foto de perfil, biografía y las publicaciones marcadas como "Públicas" son visibles para otros usuarios. Las publicaciones marcadas como "Conexiones" solo son visibles para las personas con las que estás conectado. Tu ubicación exacta nunca se muestra a otros usuarios: solo la ciudad que elijas mostrar, si decides hacerlo.' },
  privacyH6: {
    English: '6. Data Storage',
    Español: '6. Almacenamiento de Datos' },
  privacyP6: {
    English: 'Your information is stored on your device, and — for features that require it, such as sharing posts and processing ticket purchases — on secure servers operated by our infrastructure providers. We take reasonable measures to protect your data but cannot guarantee absolute security.',
    Español: 'Tu información se almacena en tu dispositivo y, para las funciones que lo requieren, como compartir publicaciones y procesar compras de boletos, en servidores seguros operados por nuestros proveedores de infraestructura. Tomamos medidas razonables para proteger tus datos, pero no podemos garantizar una seguridad absoluta.' },
  privacyH7: {
    English: '7. Data Sharing',
    Español: '7. Compartir Datos' },
  privacyP7: {
    English: 'We do not sell your personal information. We share data only with service providers necessary to operate the App (such as Stripe for payments and Google for location/maps services), and when required by law.',
    Español: 'No vendemos tu información personal. Solo compartimos datos con los proveedores de servicios necesarios para operar la App (como Stripe para los pagos y Google para los servicios de ubicación y mapas), y cuando la ley lo exige.' },
  privacyH8: {
    English: '8. Your Choices',
    Español: '8. Tus Opciones' },
  privacyP8a: {
    English: 'You can edit or delete your profile information at any time through Edit Profile. You can disable location access and notifications through Settings or your device\'s system settings.',
    Español: 'Puedes editar o eliminar la información de tu perfil en cualquier momento desde Editar Perfil. Puedes desactivar el acceso a la ubicación y las notificaciones desde Configuración o desde los ajustes de tu dispositivo.' },
  privacyP8b: {
    English: 'You can delete your account from within the App at any time: Settings → Privacy → Delete Account. This removes your profile, posts, comments, connections and saved items. It cannot be undone.',
    Español: 'Puedes eliminar tu cuenta desde la App en cualquier momento: Configuración → Privacidad → Eliminar Cuenta. Esto elimina tu perfil, publicaciones, comentarios, conexiones y elementos guardados. No se puede deshacer.' },
  privacyP8c: {
    English: 'Records of ticket purchases and payments are kept after account deletion, as tax and accounting law requires us to retain transaction records. These records are separated from your profile and are not shown to other users.',
    Español: 'Los registros de compras de boletos y pagos se conservan tras la eliminación de la cuenta, ya que la legislación fiscal y contable nos obliga a conservar los registros de transacciones. Estos registros se separan de tu perfil y no se muestran a otros usuarios.' },
  privacyH9: {
    English: '9. Children\'s Privacy',
    Español: '9. Privacidad de los Menores' },
  privacyP9: {
    English: 'FourCircle is not intended for children under 13. We do not knowingly collect information from children under 13.',
    Español: 'FourCircle no está dirigida a menores de 13 años. No recopilamos a sabiendas información de menores de 13 años.' },
  privacyH10: {
    English: '10. Changes to This Policy',
    Español: '10. Cambios a Esta Política' },
  privacyP10: {
    English: 'We may update this Privacy Policy from time to time. We will notify you of material changes through the App.',
    Español: 'Podemos actualizar esta Política de Privacidad de vez en cuando. Te notificaremos de los cambios importantes a través de la App.' },
  privacyH11: {
    English: '11. Contact Us',
    Español: '11. Contáctanos' },
  privacyP11: {
    English: 'Questions about this Privacy Policy can be sent to support@fourcircle.app.',
    Español: 'Las preguntas sobre esta Política de Privacidad pueden enviarse a support@fourcircle.app.' },
  sampleEventCannotRegister: {
    English: 'This is a sample event and cannot be registered for.',
    Español: 'Este es un evento de muestra y no se puede registrar.' },
  eventNotFoundBody: {
    English: 'This event could not be found. It may have been deleted.',
    Español: 'No se encontró este evento. Es posible que haya sido eliminado.' },
  signInToRegister: {
    English: 'You need to be signed in to register for an event.',
    Español: 'Debes iniciar sesión para registrarte en un evento.' },
  eventStillUploading: {
    English: 'This event has not finished uploading. Check your connection and try again.',
    Español: 'Este evento aún no ha terminado de subirse. Revisa tu conexión e inténtalo de nuevo.' },
  couldNotSubmit: { English: 'Could not submit', Español: 'No se pudo enviar' },
  claimDidNotReachUs: {
    English: 'Your claim did not reach us. Check your connection and try again.',
    Español: 'Tu solicitud no nos llegó. Revisa tu conexión e inténtalo de nuevo.' },
  registrationDidNotReachUs: {
    English: 'Your registration did not reach us. Check your connection and try again.',
    Español: 'Tu registro no nos llegó. Revisa tu conexión e inténtalo de nuevo.' },
  continueWord: { English: 'Continue', Español: 'Continuar' },
  madeWithLove: { English: 'Made with ♥ for the faith community', Español: 'Hecho con ♥ para la comunidad de fe' },
  allowOthersViewProfile: { English: 'Allow others to view your profile', Español: 'Permitir que otros vean tu perfil' },
  showLocationOnProfile: { English: 'Show Location on Profile', Español: 'Mostrar Ubicación en el Perfil' },
  displayCityOnProfile: { English: 'Display your city on your profile', Español: 'Mostrar tu ciudad en tu perfil' },
  security: { English: 'Security', Español: 'Seguridad' },
  comingSoon: { English: 'Coming soon', Español: 'Próximamente' },
  dangerZone: { English: 'Danger Zone', Español: 'Zona de Peligro' },
  deleteAccountDesc: { English: 'Permanently delete your profile and data from this device', Español: 'Eliminar permanentemente tu perfil y datos de este dispositivo' },
  notifShares: { English: 'Shares', Español: 'Compartidos' },
  notifSharesDesc: { English: 'When someone shares your post', Español: 'Cuando alguien comparte tu publicación' },
  notifChurchPosts: { English: 'Church Updates', Español: 'Actualizaciones de la Iglesia' },
  notifChurchPostsDesc: { English: 'When a connected church posts', Español: 'Cuando una iglesia conectada publica' },
  notifEvents: { English: 'Events', Español: 'Eventos' },
  notifEventsDesc: { English: 'New events near you or from churches you follow', Español: 'Nuevos eventos cerca de ti o de iglesias que sigues' },
  notifInvites: { English: 'Invitations', Español: 'Invitaciones' },
  notifInvitesDesc: { English: 'When someone invites you', Español: 'Cuando alguien te invita' },
  notifVerification: { English: 'Verification Updates', Español: 'Actualizaciones de Verificación' },
  notifVerificationDesc: { English: 'Church verification status', Español: 'Estado de verificación de la iglesia' },
  notifAnnouncements: { English: 'App Announcements', Español: 'Anuncios de la App' },
  notifAnnouncementsDesc: { English: 'News and updates from FourCircle', Español: 'Noticias y actualizaciones de FourCircle' },
  gettingStartedGuide: { English: 'Getting Started Guide', Español: 'Guía de Introducción' },
  emailSupport: { English: 'Email Support', Español: 'Correo de Soporte' },
  ourMission: { English: 'Our Mission', Español: 'Nuestra Misión' },
  commentsTitle: { English: 'Comments', Español: 'Comentarios' },
  addComment: { English: 'Add a comment...', Español: 'Añade un comentario...' },
  replyTo: { English: 'Reply to', Español: 'Responder a' },
  hideReplies: { English: 'Hide replies', Español: 'Ocultar respuestas' },
  view: { English: 'View', Español: 'Ver' },
  repliesWord: { English: 'replies', Español: 'respuestas' },
  replyWord: { English: 'reply', Español: 'respuesta' },
  loadingDetails: { English: 'Loading details...', Español: 'Cargando detalles...' },
  church: { English: 'Church', Español: 'Iglesia' },
  seeReviews: { English: 'See reviews', Español: 'Ver reseñas' },
  tapToOpenMaps: { English: 'Tap to open in Maps', Español: 'Toca para abrir en Mapas' },
  noPostsYet: { English: 'No posts yet', Español: 'Aún no hay publicaciones' },
  churchNoPostsSub: { English: "This church hasn't posted anything yet", Español: 'Esta iglesia aún no ha publicado nada' },
  savedToChurches: { English: 'Saved to your churches', Español: 'Guardado en tus iglesias' },
  reviews: { English: 'Reviews', Español: 'Reseñas' },
  noReviewsAvailable: { English: 'No reviews available', Español: 'No hay reseñas disponibles' },
  tapToChangePhoto: { English: 'Tap to change photo', Español: 'Toca para cambiar la foto' },
  churchInformation: { English: 'Church Information', Español: 'Información de la Iglesia' },
  churchName: { English: 'Church Name', Español: 'Nombre de la Iglesia' },
  personalInformation: { English: 'Personal Information', Español: 'Información Personal' },
  firstName: { English: 'First Name', Español: 'Nombre' },
  lastName: { English: 'Last Name', Español: 'Apellido' },
  bio: { English: 'Bio', Español: 'Biografía' },
  cityState: { English: 'City & State', Español: 'Ciudad y Estado' },
  saveChanges: { English: 'Save Changes', Español: 'Guardar Cambios' },
  createEventTitle: { English: 'Create Event', Español: 'Crear Evento' },
  draft: { English: 'Draft', Español: 'Borrador' },
  addEventBanner: { English: 'Add Event Banner', Español: 'Añadir Banner del Evento' },
  startLabel: { English: 'START', Español: 'INICIO' },
  endLabel: { English: 'END', Español: 'FIN' },
  dateLabel: { English: 'Date', Español: 'Fecha' },
  timeLabel: { English: 'Time', Español: 'Hora' },
  startDateRequired: { English: 'Start date is required', Español: 'Se requiere fecha de inicio' },
  repeatLabel: { English: 'Repeat', Español: 'Repetir' },
  speakersGuests: { English: 'Speakers & Guests', Español: 'Oradores e Invitados' },
  venueType: { English: 'Venue Type', Español: 'Tipo de Lugar' },
  uploadSeatingChart: { English: 'Upload seating chart or venue map', Español: 'Subir plano de asientos o mapa del lugar' },
  // The screen-reader label on the venue map now shown on the event page.
  venueMapLabel: { English: 'Venue map', Español: 'Mapa del lugar' },
  buildTimeline: { English: 'Build your event timeline step by step.', Español: 'Construye el cronograma de tu evento paso a paso.' },
  noAgendaYet: { English: 'No agenda yet', Español: 'Aún no hay agenda' },
  freeEvent: { English: 'Free Event', Español: 'Evento Gratuito' },
  noPayment: { English: 'No payment', Español: 'Sin pago' },
  paidEvent: { English: 'Paid Event', Español: 'Evento de Pago' },
  setPrice: { English: 'Set price', Español: 'Establecer precio' },
  revenueBreakdown: { English: 'Revenue Breakdown', Español: 'Desglose de Ingresos' },
  ticketPriceLabel: { English: 'Ticket Price', Español: 'Precio del Boleto' },
  youReceive: { English: 'You Receive', Español: 'Tú Recibes' },
  eventPreview: { English: 'Event Preview', Español: 'Vista Previa del Evento' },
  previewHintTab: { English: 'This is how your event will appear in the Events tab', Español: 'Así es como aparecerá tu evento en la pestaña de Eventos' },
  previewHintUsers: { English: 'This is how your event will appear to users', Español: 'Así es como los usuarios verán tu evento' },
  back: { English: 'Back', Español: 'Atrás' },

  // Notifications screen
  markAllRead: { English: 'Mark all read', Español: 'Marcar todo como leído' },
  clearAll: { English: 'Clear all', Español: 'Borrar todo' },
  clearAllNotificationsQ: { English: 'Clear all notifications?', Español: '¿Borrar todas las notificaciones?' },
  clearAllNotificationsMsg: { English: 'This cannot be undone.', Español: 'Esto no se puede deshacer.' },
  noNotificationsYet: { English: 'No notifications yet', Español: 'Aún no hay notificaciones' },
  typeLike: { English: 'Like', Español: 'Me gusta' },
  typeChurchPost: { English: 'Church Post', Español: 'Publicación de Iglesia' },
  typeEvent: { English: 'Event', Español: 'Evento' },
  typeComment: { English: 'Comment', Español: 'Comentario' },
  typeShare: { English: 'Share', Español: 'Compartir' },
  typeInvite: { English: 'Invite', Español: 'Invitación' },
  typeVerification: { English: 'Verification', Español: 'Verificación' },
  typeAnnouncement: { English: 'Announcement', Español: 'Anuncio' },
  typeFollow: { English: 'Follow', Español: 'Seguidor' },

  // Connections screen
  connections: { English: 'Connections', Español: 'Conexiones' },
  // The post-visibility toggle in the composer. Its other state reuses
  // `connections` above.
  visibilityPublic: { English: 'Public', Español: 'Público' },
  // The line under the composer. Both name a feed tab, so each carries that
  // tab's own Spanish: Discover is Descubrir and For You is Para Ti.
  visibleInDiscover: { English: 'Visible to everyone in Discover', Español: 'Visible para todos en Descubrir' },
  visibleToConnectionsOnly: { English: 'Visible only to your connections in For You', Español: 'Visible solo para tus conexiones en Para Ti' },
  // Before an event organiser's name on a shared event card.
  byWord: { English: 'by', Español: 'por' },
  // The photo gallery on a profile. "See More" is followed by a count in
  // brackets, which needs no translating.
  seeMore: { English: 'See More', Español: 'Ver más' },
  showLess: { English: 'Show Less', Español: 'Ver menos' },
  // Stands in for a church account that has not been named yet.
  yourChurch: { English: 'Your Church', Español: 'Tu Iglesia' },
  // The share sheet. {name} is replaced with the profile's name at runtime.
  shareProfileMessage: { English: 'Check out {name} on FourCircle!', Español: '¡Mira a {name} en FourCircle!' },
  // Lower case, for the profile line "7 connections". The capitalised
  // `connections` above labels a screen and is kept for it.
  connectionsLower: { English: 'connections', Español: 'conexiones' },
  connectionLower: { English: 'connection', Español: 'conexión' },
  // Capitalised singular, for the count on someone's profile. `connections`
  // above is the capitalised plural and keeps labelling the screen.
  connection: { English: 'Connection', Español: 'Conexión' },
  noConnectionsYet: { English: 'No connections yet', Español: 'Aún no tienes conexiones' },
  discoverBelievers: { English: 'Discover believers and churches in the Community tab', Español: 'Descubre creyentes e iglesias en la pestaña de Comunidad' },
  goToCommunity: { English: 'Go to Community', Español: 'Ir a Comunidad' },
  member: { English: 'Member', Español: 'Miembro' },
  remove: { English: 'Remove', Español: 'Eliminar' },
  removeConnectionTitle: { English: 'Remove Connection', Español: 'Eliminar Conexión' },
  people: { English: 'People', Español: 'Personas' },
  disconnect: { English: 'Disconnect', Español: 'Desconectar' },
  // {name} is replaced with the connection's name at runtime
  removeConnectionMsg: { English: 'Remove {name} from your connections?', Español: '¿Eliminar a {name} de tus conexiones?' },

  // Activity screen
  activity: { English: 'Activity', Español: 'Actividad' },
  postsYouLike: { English: 'Posts you like or comment on will appear here.', Español: 'Las publicaciones que te gusten o comentes aparecerán aquí.' },

  // My Events screen
  publish: { English: 'Publish', Español: 'Publicar' },
  publishedTitle: { English: 'Published!', Español: '¡Publicado!' },
  publishedBody: { English: 'Your event is now live.', Español: 'Tu evento ya está publicado.' },

  // Ticket success screen
  registrationComplete: { English: 'Registration Complete', Español: 'Registro Completado' },
  confirmed: { English: 'Confirmed', Español: 'Confirmado' },
  tickets: { English: 'Tickets', Español: 'Boletos' },
  viewEventDetails: { English: 'View Event Details', Español: 'Ver Detalles del Evento' },
  backToEvents: { English: 'Back to Events', Español: 'Volver a Eventos' },
  deleteEventTitle: { English: 'Delete Event', Español: 'Eliminar Evento' },
  // {title} is replaced with the event title at runtime
  deleteEventMsg: { English: 'Delete "{title}"? This cannot be undone.', Español: '¿Eliminar "{title}"? Esto no se puede deshacer.' },

  // Earnings screen
  availableBalance: { English: 'Available Balance', Español: 'Saldo Disponible' },
  totalNetRevenue: { English: 'Total Net Revenue', Español: 'Ingresos Netos Totales' },
  ticketsSold: { English: 'Tickets Sold', Español: 'Boletos Vendidos' },
  paidEvents: { English: 'Paid Events', Español: 'Eventos de Pago' },
  attendees: { English: 'Attendees', Español: 'Asistentes' },
  eventBreakdown: { English: 'Event Breakdown', Español: 'Desglose por Evento' },
  noEarningsYet: { English: 'No earnings yet', Español: 'Aún no hay ganancias' },
  createPaidEvent: { English: 'Create a paid event to start earning', Español: 'Crea un evento de pago para empezar a ganar' },
  requestWithdrawal: { English: 'Request Withdrawal', Español: 'Solicitar Retiro' },
  payoutAccount: { English: 'Payout Account', Español: 'Cuenta de Pagos' },
  connectStripe: { English: 'Connect Stripe Account', Español: 'Conectar Cuenta de Stripe' },
  forInstantPayouts: { English: 'For instant, secure payouts', Español: 'Para pagos instantáneos y seguros' },
  recommended: { English: 'Recommended', Español: 'Recomendado' },
  withdrawalHistory: { English: 'Withdrawal History', Español: 'Historial de Retiros' },

  // Auth: login / forgot password
  welcome: { English: 'Welcome', Español: 'Bienvenido' },
  signInSubtitle: { English: 'Sign in to your FourCircle account', Español: 'Inicia sesión en tu cuenta de FourCircle' },
  password: { English: 'Password', Español: 'Contraseña' },
  enterYourPassword: { English: 'Enter your password', Español: 'Ingresa tu contraseña' },
  forgotPassword: { English: 'Forgot password?', Español: '¿Olvidaste tu contraseña?' },
  signIn: { English: 'Sign In', Español: 'Iniciar Sesión' },
  createAnAccount: { English: 'Create an Account', Español: 'Crear una Cuenta' },
  agreeSignIn: { English: 'By signing in you agree to our ', Español: 'Al iniciar sesión aceptas nuestra ' },
  resetPassword: { English: 'Reset Password', Español: 'Restablecer Contraseña' },
  resetPasswordSub: { English: 'Enter your email and we will send you a reset link.', Español: 'Ingresa tu correo y te enviaremos un enlace para restablecerla.' },
  sendResetLink: { English: 'Send Reset Link', Español: 'Enviar Enlace' },
  backToSignIn: { English: 'Back to Sign In', Español: 'Volver a Iniciar Sesión' },

  // Auth: sign up
  confirmPassword: { English: 'Confirm Password', Español: 'Confirmar Contraseña' },
  reenter: { English: 'Re-enter', Español: 'Reingresar' },
  eightPlusChars: { English: '8+ characters', Español: '8+ caracteres' },
  individualBeliever: { English: 'Individual believer', Español: 'Creyente individual' },
  ministryOrOrg: { English: 'Ministry or organization', Español: 'Ministerio u organización' },
  alreadyHaveAccount: { English: 'Already have an account? ', Español: '¿Ya tienes una cuenta? ' },
  agreeCreateAccount: { English: 'By creating an account, you agree to our ', Español: 'Al crear una cuenta, aceptas nuestros ' },

  // Sign-up detail screens
  personalAccount: { English: 'Personal Account', Español: 'Cuenta Personal' },
  churchAccount: { English: 'Church Account', Español: 'Cuenta de Iglesia' },
  emailAddress: { English: 'Email Address', Español: 'Correo Electrónico' },
  passwordsMatch: { English: 'Passwords match', Español: 'Las contraseñas coinciden' },
  denomination: { English: 'Denomination', Español: 'Denominación' },
  churchAddress: { English: 'Church Address', Español: 'Dirección de la Iglesia' },
  churchEmail: { English: 'Church Email', Español: 'Correo de la Iglesia' },
  phoneNumber: { English: 'Phone Number', Español: 'Número de Teléfono' },

  // Edit event
  editEvent: { English: 'Edit Event', Español: 'Editar Evento' },
  eventNotFound: { English: 'Event not found', Español: 'Evento no encontrado' },
  title: { English: 'Title', Español: 'Título' },
  description: { English: 'Description', Español: 'Descripción' },
  ticketType: { English: 'Ticket Type', Español: 'Tipo de Boleto' },
  paid: { English: 'Paid', Español: 'De Pago' },

  // Checkout
  payWith: { English: 'Pay with', Español: 'Pagar con' },
  cardNumber: { English: 'Card Number', Español: 'Número de Tarjeta' },
  expiry: { English: 'Expiry', Español: 'Vencimiento' },
  contactEmail: { English: 'Contact Email', Español: 'Correo de Contacto' },
  saveCard: { English: 'Save card for future purchases', Español: 'Guardar tarjeta para futuras compras' },
  termsConditions: { English: 'Terms & Conditions', Español: 'Términos y Condiciones' },
  agreeTerms: { English: 'I agree to the above terms and conditions.', Español: 'Acepto los términos y condiciones anteriores.' },
  platformFee: { English: 'Platform Fee', Español: 'Tarifa de la Plataforma' },
  serviceFee: { English: 'Service Fee', Español: 'Tarifa de Servicio' },
  processingFee: { English: 'Processing Fee', Español: 'Tarifa de Procesamiento' },
  feesPaidByBuyer: { English: 'Fees (paid by buyer)', Español: 'Tarifas (pagadas por el comprador)' },
  buyerPays: { English: 'Buyer Pays', Español: 'El Comprador Paga' },
  thePriceHasChanged: { English: 'The price has changed', Español: 'El precio ha cambiado' },
  thisEventNowCosts: { English: 'This event now costs', Español: 'Este evento ahora cuesta' },
  inTotal: { English: 'in total', Español: 'en total' },
  payoutsThroughStripe: {
    English: 'Ticket money is paid out through Stripe. You enter your bank details on Stripe’s own site, never here, and payouts arrive automatically after each event.',
    Español: 'El dinero de los boletos se paga a través de Stripe. Ingresas los datos de tu banco en el sitio de Stripe, nunca aquí, y los pagos llegan automáticamente después de cada evento.' },
  notAvailableYet: { English: 'Not available yet', Español: 'Aún no disponible' },
  stripeNotSwitchedOn: {
    English: 'Connecting a Stripe account is not switched on yet. Nothing can be paid out until it is, and no tickets are being charged in the meantime.',
    Español: 'Conectar una cuenta de Stripe aún no está activado. No se puede pagar nada hasta entonces, y mientras tanto no se cobra ningún boleto.' },
  noPayoutAccountYet: { English: 'No payout account yet', Español: 'Aún no hay cuenta de pago' },
  withdrawalsNeedStripe: {
    English: 'Withdrawals need a connected Stripe account, which is not switched on yet. See the Settings tab.',
    Español: 'Los retiros requieren una cuenta de Stripe conectada, que aún no está activada. Consulta la pestaña de Configuración.' },
  total: { English: 'Total', Español: 'Total' },
  payLater: { English: 'Pay Later', Español: 'Pagar Después' },

  // Church setup / claim / register
  setUpYourChurch: { English: 'Set Up Your Church', Español: 'Configura Tu Iglesia' },
  claimYourChurch: { English: 'Claim Your Church', Español: 'Reclama Tu Iglesia' },
  alreadyInFourCircle: { English: 'Already in FourCircle', Español: 'Ya está en FourCircle' },
  registerNewChurch: { English: 'Register New Church', Español: 'Registrar Nueva Iglesia' },
  getListedVerified: { English: 'Get listed & verified', Español: 'Aparece en la lista y verifícate' },
  findYourChurch: { English: 'Find Your Church', Español: 'Encuentra Tu Iglesia' },
  isThisYourChurch: { English: 'Is this your church?', Español: '¿Es esta tu iglesia?' },
  confirmChurch: { English: 'Confirm Church', Español: 'Confirmar Iglesia' },
  officialChurchEmail: { English: 'Official Church Email', Español: 'Correo Oficial de la Iglesia' },
  churchWebsite: { English: 'Church Website', Español: 'Sitio Web de la Iglesia' },
  additionalNotes: { English: 'Additional Notes', Español: 'Notas Adicionales' },
  photoProof: { English: 'Photo proof', Español: 'Prueba fotográfica' },
  reviewPeriod: { English: 'Review Period', Español: 'Período de Revisión' },
  afterApproval: { English: 'After approval', Español: 'Después de la aprobación' },
  goToMyProfile: { English: 'Go to My Profile', Español: 'Ir a Mi Perfil' },
  listed: { English: 'Listed', Español: 'Listada' },
  churchDetails: { English: 'Church Details', Español: 'Detalles de la Iglesia' },
  churchSubmitted: { English: 'Church Submitted!', Español: '¡Iglesia Enviada!' },
  submitForReview: { English: 'Submit for Review', Español: 'Enviar para Revisión' },
  verification: { English: 'Verification', Español: 'Verificación' },
  verificationPending: { English: 'Verification Pending', Español: 'Verificación Pendiente' },

  // Edit church profile
  editChurchProfile: { English: 'Edit Church Profile', Español: 'Editar Perfil de Iglesia' },
  amenities: { English: 'Amenities', Español: 'Comodidades' },
  ministries: { English: 'Ministries', Español: 'Ministerios' },
  noMinistriesYet: { English: 'No ministries added yet', Español: 'Aún no se han añadido ministerios' },
  addServiceTime: { English: 'Add Service Time', Español: 'Añadir Horario de Servicio' },
  galleryPhotos: { English: 'Gallery Photos', Español: 'Fotos de la Galería' },
  profilePhoto: { English: 'Profile Photo', Español: 'Foto de Perfil' },
  photos: { English: 'Photos', Español: 'Fotos' },
  fromLabel: { English: 'From', Español: 'Desde' },

  // Community screen
  yourFeedQuiet: { English: 'Your feed is quiet', Español: 'Tu feed está vacío' },
  browseDiscover: { English: 'Browse Discover', Español: 'Explorar Descubrir' },
  editPost: { English: 'Edit Post', Español: 'Editar Publicación' },
  deletePost: { English: 'Delete Post', Español: 'Eliminar Publicación' },
  reportPost: { English: 'Report Post', Español: 'Reportar Publicación' },
  whyReporting: { English: 'Why are you reporting this post?', Español: '¿Por qué reportas esta publicación?' },
  plusFees: { English: '+ fees', Español: '+ tarifas' },
  myTickets: { English: 'My Tickets', Español: 'Mis Boletos' },
  refundRequests: { English: 'Refund Requests', Español: 'Solicitudes de Reembolso' },
  payoutsDue: { English: 'Payouts Due', Español: 'Pagos Pendientes' },
  ticketingTerms: {
    English: 'Ticketing & Refund Terms',
    Español: 'Términos de Boletos y Reembolsos' },
  seeFullTerms: { English: 'See full terms', Español: 'Ver términos completos' },
  freeRegTerms: {
    English: "By registering you agree to FourCircle's Terms of Service and Privacy Policy. Registration is free and may be cancelled by the organizer.",
    Español: 'Al registrarte aceptas los Términos del Servicio y la Política de Privacidad de FourCircle. El registro es gratuito y el organizador puede cancelarlo.' },
  cancelMeansFullRefund: {
    English: 'If the organiser cancels, you get a full refund automatically.',
    Español: 'Si el organizador cancela, recibes un reembolso completo automáticamente.' },
  feesShownBeforeYouPay: {
    English: 'Fees are shown before you pay.',
    Español: 'Las tarifas se muestran antes de pagar.' },
  // The line under the refund policy on the registration screen. Separate
  // from agreeTerms, which labels the tick box: this one is the link.
  byRegisteringAgreeTerms: {
    English: 'By registering, you agree to the FourCircle Terms and Conditions.',
    Español: 'Al registrarte, aceptas los Términos y Condiciones de FourCircle.' },
  agreeTicketingTerms: {
    English: 'I agree to the FourCircle Ticketing, Refund and Payout Terms.',
    Español: 'Acepto los Términos de Boletos, Reembolsos y Pagos de FourCircle.' },
  mustAgreeTerms: {
    English: 'Agree to the ticketing terms to publish a paid event.',
    Español: 'Acepta los términos de boletos para publicar un evento de pago.' },
  totalWithFees: { English: 'Total with fees', Español: 'Total con tarifas' },
  perTicket: { English: 'per ticket', Español: 'por boleto' },
  ownersOnly: { English: 'Owners only', Español: 'Solo para propietarios' },
  noPayouts: { English: 'No paid events yet', Español: 'Aún no hay eventos de pago' },
  noPayoutsBody: {
    English: 'Once a paid event sells tickets, what it owes its organiser appears here.',
    Español: 'Cuando un evento de pago venda boletos, lo que se le debe al organizador aparecerá aquí.' },
  payoutHowTo: {
    // Was a set of instructions for doing it by hand in the Stripe
    // dashboard. The button does it now, so the note describes what the
    // button will do instead of what you have to do.
    English: 'Paying an organiser sends the money from their Stripe balance to their bank. Held until three business days after the event, and refused while a dispute is open.',
    Español: 'Pagar a un organizador envía el dinero de su saldo de Stripe a su banco. Se retiene hasta tres días hábiles después del evento, y se rechaza mientras haya una disputa abierta.' },
  dueNow: { English: 'Due now', Español: 'Pendientes ahora' },
  onHold: { English: 'On hold', Español: 'En espera' },
  notYetDue: { English: 'Not yet due', Español: 'Aún no vencen' },
  alreadyReleased: { English: 'Released', Español: 'Liberados' },
  // Was 'Mark released', which described the old behaviour precisely: it
  // recorded that somebody had sent the money by hand in Stripe. The button
  // sends it now, and a label that says "mark" on the control that moves
  // somebody's money is the wrong word in the wrong place.
  markReleased: { English: 'Pay the organiser', Español: 'Pagar al organizador' },
  releasedOn: { English: 'Released', Español: 'Liberado el' },
  hold: { English: 'Hold', Español: 'Retener' },
  unhold: { English: 'Release hold', Español: 'Quitar retención' },
  noEndDateWarning: {
    English: 'No end date recorded, so no payout date can be worked out. Edit the event to add one.',
    Español: 'No hay fecha de finalización, así que no se puede calcular la fecha de pago. Edita el evento para añadirla.' },
  openDisputesWarning: {
    English: 'open dispute(s) — consider holding this payout',
    Español: 'disputa(s) abierta(s) — considera retener este pago' },
  owedToYou: { English: 'Owed to you', Español: 'Se te debe' },
  owedBack: { English: 'owed back', Español: 'debes' },
  byEvent: { English: 'By event', Español: 'Por evento' },
  payoutDue: { English: 'Payout', Español: 'Pago' },
  payoutDateUnknown: { English: 'Payout date not set', Español: 'Fecha de pago sin definir' },
  payoutRule: {
    English: 'Released 3 business days after your event ends. It cannot be withdrawn earlier.',
    Español: 'Se libera 3 días hábiles después de que termine tu evento. No se puede retirar antes.' },
  pd01: { English: 'Could not record it', Español: 'No se pudo registrar' },
  pd02: { English: 'Marked as released', Español: 'Marcado como liberado' },
  pd03: { English: 'Held', Español: 'Retenido' },
  pd04: {
    English: 'This payout will not be released until you unhold it.',
    Español: 'Este pago no se liberará hasta que quites la retención.' },
  pd05: { English: 'No longer held', Español: 'Ya no está retenido' },
  pd06: { English: 'Unnamed organiser', Español: 'Organizador sin nombre' },
  pd07: { English: 'cancelled', Español: 'cancelado' },
  pd08: { English: 'gross', Español: 'bruto' },
  pd09: { English: 'refunded', Español: 'reembolsado' },
  pd10: { English: 'owed back', Español: 'por devolver' },
  pd11: { English: 'Ends', Español: 'Termina' },
  pd12: { English: 'Due', Español: 'Vence' },
  pd13: { English: 'Saving…', Español: 'Guardando…' },
  pd14: { English: 'Released after your event', Español: 'Se libera después de tu evento' },
  pd15: {
    English: 'Ticket money sits in your Stripe account from the moment somebody buys, and is released to your bank 3 business days after your event ends. It cannot be withdrawn before then. Your bank may take a few more days to show it.',
    Español: 'El dinero de los boletos queda en tu cuenta de Stripe desde que alguien compra, y se libera a tu banco 3 días hábiles después de que termine tu evento. No se puede retirar antes. Tu banco puede tardar unos días más en mostrarlo.' },
  pd16: { English: 'Gross Ticket Sales', Español: 'Ventas Brutas de Boletos' },
  pd17: { English: 'Refunded to Buyers', Español: 'Reembolsado a Compradores' },
  pd18: { English: 'Owed Back to FourCircle', Español: 'Debido a FourCircle' },
  pd19: { English: 'Owed to You', Español: 'Se te Debe' },
  // What a free event's cancellation says instead of "refunded in full".
  // The door.
  // The control under a post in another language. These were written into
  // PostCard.tsx directly, so a Spanish reader got a button saying
  // "Translate" in English — on the translation feature itself.
  translateAction: { English: 'Translate', Español: 'Traducir' },
  seeOriginal: { English: 'See original', Español: 'Ver original' },
  translatingWord: { English: 'Translating…', Español: 'Traduciendo…' },
  translateFailedRetry: {
    English: 'Translation failed – tap to retry',
    Español: 'No se pudo traducir: toca para reintentar' },
  checkIn: { English: 'Check in', Español: 'Registro de entrada' },
  checkInAction: { English: 'Check in', Español: 'Registrar' },
  checkedIn: { English: 'Checked in', Español: 'Registrado' },
  checkedInLower: { English: 'checked in', Español: 'registrados' },
  alreadyCheckedIn: { English: 'Already checked in', Español: 'Ya registrado' },
  wrongEvent: { English: 'Wrong event', Español: 'Evento equivocado' },
  ticketRefunded: { English: 'Ticket was refunded', Español: 'El boleto fue reembolsado' },
  eventCancelledWord: { English: 'Event is cancelled', Español: 'El evento está cancelado' },
  notYourEvent: { English: 'Not your event', Español: 'No es tu evento' },
  ticketNotValid: { English: 'Not a valid ticket', Español: 'Boleto no válido' },
  scanWord: { English: 'Scan', Español: 'Escanear' },
  attendeesWord: { English: 'Attendees', Español: 'Asistentes' },
  seatWord: { English: 'seat', Español: 'lugar' },
  seatsWord: { English: 'seats', Español: 'lugares' },
  inWord: { English: 'in', Español: 'dentro' },
  allInWord: { English: 'All in', Español: 'Todos dentro' },
  ofWord: { English: 'of', Español: 'de' },
  waitingToSync: { English: 'waiting to sync', Español: 'por sincronizar' },
  searchByName: { English: 'Search by name', Español: 'Buscar por nombre' },
  nobodyByThatName: { English: 'Nobody by that name.', Español: 'Nadie con ese nombre.' },
  nobodyRegisteredYet: { English: 'Nobody has registered yet.', Español: 'Nadie se ha registrado todavía.' },
  cameraNeededForCheckin: {
    English: 'FourCircle needs the camera to scan tickets at the door.',
    Español: 'FourCircle necesita la cámara para escanear boletos en la entrada.' },
  allowCamera: { English: 'Allow camera', Español: 'Permitir cámara' },
  yourTicketQr: { English: 'Show this at the door', Español: 'Muestra esto en la entrada' },
  registrationClosedShort: { English: 'Registration closed', Español: 'Inscripciones cerradas' },
  registrationClosedBody: {
    English: 'Registration for this event has closed.',
    Español: 'Las inscripciones para este evento están cerradas.' },
  pickADate: { English: 'Pick a date', Español: 'Elige una fecha' },
  pickATime: { English: 'Pick a time', Español: 'Elige una hora' },
  closeRegistrationEarly: {
    English: 'Close registration early', Español: 'Cerrar inscripciones antes' },
  closesAtStartByDefault: {
    English: 'Otherwise it closes when the event starts.',
    Español: 'De lo contrario, se cierra cuando empieza el evento.' },
  closesAtEndByDefault: {
    English: 'Otherwise it stays open until the event ends.',
    Español: 'De lo contrario, permanece abierta hasta que termina el evento.' },
  toldItIsOff: { English: 'told it is off', Español: 'avisados de la cancelación' },
  cancelEventTitle: { English: 'Cancel this event?', Español: '¿Cancelar este evento?' },
  cancelEventConfirm: { English: 'Cancel and refund', Español: 'Cancelar y reembolsar' },
  cancelEventShort: { English: 'Cancel event', Español: 'Cancelar evento' },
  cancelledWord: { English: 'Cancelled', Español: 'Cancelado' },
  ce01: { English: 'Everyone who bought a ticket to', Español: 'Todos los que compraron un boleto para' },
  ce02: {
    English: 'is refunded in full, including fees, and told why. This cannot be undone.',
    Español: 'recibirán un reembolso completo, con tarifas incluidas, y se les dirá por qué. Esto no se puede deshacer.' },
  ce03: { English: 'Could not cancel it', Español: 'No se pudo cancelar' },
  ce04: { English: 'Event cancelled', Español: 'Evento cancelado' },
  ce05: { English: 'refunded', Español: 'reembolsados' },
  ce06: {
    English: 'could not be refunded — check Stripe',
    Español: 'no se pudieron reembolsar — revisa Stripe' },
  ce07: { English: 'of', Español: 'de' },
  ce08: { English: 'refunded in full', Español: 'reembolsados por completo' },
  ce09: { English: 'Refunding…', Español: 'Reembolsando…' },
  noRefundRequests: { English: 'Nothing to answer', Español: 'Nada que responder' },
  noRefundRequestsBody: {
    English: 'Refund requests from people who bought tickets to your events appear here.',
    Español: 'Las solicitudes de reembolso de quienes compraron boletos para tus eventos aparecen aquí.' },
  needsAnAnswer: { English: 'Needs an answer', Español: 'Necesita respuesta' },
  alreadyAnswered: { English: 'Already answered', Español: 'Ya respondidas' },
  approve: { English: 'Approve', Español: 'Aprobar' },
  decline: { English: 'Decline', Español: 'Rechazar' },
  approveRefundTitle: { English: 'Approve this refund?', Español: '¿Aprobar este reembolso?' },
  declineRefund: { English: 'Decline the refund', Español: 'Rechazar el reembolso' },
  declineReasonShown: {
    English: 'The attendee is shown your reason, so write something they can understand.',
    Español: 'Al asistente se le muestra tu motivo, así que escribe algo que pueda entender.' },
  sendDecline: { English: 'Send decline', Español: 'Enviar rechazo' },
  daysToRespond: { English: 'days left to respond', Español: 'días para responder' },
  refundDueToday: { English: 'Due today', Español: 'Vence hoy' },
  refundOverdue: { English: 'Overdue — they can escalate to FourCircle', Español: 'Vencida — pueden escalar a FourCircle' },
  refundEscalatedOrganizer: {
    English: 'The attendee asked FourCircle to review this.',
    Español: 'El asistente pidió a FourCircle que revise esto.' },
  rq01: { English: 'This refunds', Español: 'Esto reembolsa' },
  rq02: {
    English: 'to the buyer and takes the same amount out of your Stripe balance. It cannot be undone.',
    Español: 'al comprador y saca la misma cantidad de tu saldo de Stripe. No se puede deshacer.' },
  rq03: { English: 'Could not refund that', Español: 'No se pudo reembolsar' },
  rq04: { English: 'Refunded', Español: 'Reembolsado' },
  rq05: { English: 'The buyer has been refunded.', Español: 'Se ha reembolsado al comprador.' },
  rq06: { English: 'A reason is needed', Español: 'Se necesita un motivo' },
  rq07: {
    English: 'The attendee is shown why it was declined.',
    Español: 'Al asistente se le muestra por qué fue rechazado.' },
  rq08: { English: 'Could not decline that', Español: 'No se pudo rechazar' },
  rq09: { English: 'Declined', Español: 'Rechazado' },
  rq10: {
    English: 'The attendee has been told, with your reason.',
    Español: 'Se le informó al asistente, con tu motivo.' },
  rq11: { English: 'cancelled event, fees included', Español: 'evento cancelado, tarifas incluidas' },
  rq12: {
    English: 'Flexible — full refund up to 7 days before',
    Español: 'Flexible — reembolso completo hasta 7 días antes' },
  rq13: {
    English: 'Standard — full refund up to 48 hours before',
    Español: 'Estándar — reembolso completo hasta 48 horas antes' },
  rq14: {
    English: 'No refunds, except cancellation',
    Español: 'Sin reembolsos, salvo cancelación' },
  rq15: {
    English: 'e.g. The event is in two days and the caterer is already paid.',
    Español: 'p. ej. El evento es en dos días y el servicio de comida ya está pagado.' },
  tk01: { English: 'Could not send that', Español: 'No se pudo enviar' },
  tk02: {
    English: 'This event\u2019s policy covers your request. The organiser has 5 business days to respond.',
    Español: 'La política de este evento cubre tu solicitud. El organizador tiene 5 días hábiles para responder.' },
  tk03: {
    English: 'The organiser has 5 business days to respond.',
    Español: 'El organizador tiene 5 días hábiles para responder.' },
  tk04: { English: 'Could not escalate', Español: 'No se pudo escalar' },
  tk05: { English: 'Sent to FourCircle', Español: 'Enviado a FourCircle' },
  tk06: { English: 'We will look at this and decide.', Español: 'Lo revisaremos y decidiremos.' },
  tk07: { English: 'Reason for refund (optional)', Español: 'Motivo del reembolso (opcional)' },
  tk08: { English: 'Sending\u2026', Español: 'Enviando\u2026' },
  // edit-event, when the typed date will not parse. The example stays in
  // English because the parser reads English month names -- showing a
  // Spanish organiser 'Dic 8' would be telling them to type something the
  // app then refuses.
  // The divider over past tickets in My Tickets.
  tk11: { English: 'Past', Español: 'Pasados' },
  // The venue section on the event page.
  tk12: { English: 'Venue', Español: 'Lugar' },
  tk13: { English: 'Venue photo', Español: 'Foto del lugar' },
  // The shared date/time sheet, and the Edit Event fields that open it.
  tk14: { English: 'Select Date', Español: 'Selecciona la fecha' },
  tk15: { English: 'Select Time', Español: 'Selecciona la hora' },
  tk16: { English: 'Starts', Español: 'Comienza' },
  tk17: { English: 'e.g. 5:00 PM', Español: 'p. ej. 5:00 PM' },
  tk18: { English: 'That end is before the start', Español: 'Esa hora de fin es anterior al inicio' },
  // Releasing an organiser's payout, on the owner's Payouts Due screen.
  tk20: { English: 'Send the money', Español: 'Enviar el dinero' },
  tk21: { English: 'Payout sent', Español: 'Pago enviado' },
  tk22: { English: 'Already sent', Español: 'Ya se envió' },
  tk23: { English: 'Not cleared yet', Español: 'Aún no está disponible' },
  tk24: { English: 'Stripe refused that payout', Español: 'Stripe rechazó ese pago' },
  tk26: { English: 'Sent \u2014 but not recorded', Español: 'Enviado, pero no registrado' },
  tk25: {
    English: 'This sends the money to the organiser\u2019s bank now. It cannot be undone from here.',
    Español: 'Esto envía el dinero al banco del organizador ahora. No se puede deshacer desde aquí.',
  },
  tk19: {
    English: 'Pick a finishing time later than the one the event begins.',
    Español: 'Elige una hora de fin posterior a la hora en que comienza el evento.',
  },
  tk09: { English: 'That date could not be read', Español: 'No se pudo leer esa fecha' },
  tk10: {
    English: 'Tap the date field and choose one from the calendar.',
    Español: 'Toca el campo de fecha y elige una en el calendario.',
  },
  noTicketsTitle: { English: 'No tickets yet', Español: 'Aún no tienes boletos' },
  noTicketsBody: {
    English: 'Tickets you buy will appear here, with the codes to show at the door.',
    Español: 'Los boletos que compres aparecerán aquí, con los códigos para mostrar en la entrada.' },
  browseEvents: { English: 'Browse events', Español: 'Ver eventos' },
  ticketWord: { English: 'Ticket', Español: 'Boleto' },
  ticketActive: { English: 'Active', Español: 'Activo' },
  ticketsWord: { English: 'Tickets', Español: 'Boletos' },
  youPaid: { English: 'You paid', Español: 'Pagaste' },
  refundedWord: { English: 'Refunded', Español: 'Reembolsado' },
  refundPolicyWord: { English: 'Refund policy', Español: 'Política de reembolso' },
  requestRefund: { English: 'Request a refund', Español: 'Solicitar un reembolso' },
  sendRequest: { English: 'Send request', Español: 'Enviar solicitud' },
  refundGoesToOrganizer: {
    English: 'Your request goes to the event organiser, who has 5 business days to respond.',
    Español: 'Tu solicitud va al organizador del evento, que tiene 5 días hábiles para responder.' },
  refundRequested: { English: 'Refund requested', Español: 'Reembolso solicitado' },
  refundApproved: { English: 'Refund approved', Español: 'Reembolso aprobado' },
  refundDeclined: { English: 'Refund declined', Español: 'Reembolso rechazado' },
  refundPaid: { English: 'Refunded to your card', Español: 'Reembolsado a tu tarjeta' },
  refundEscalated: {
    English: 'FourCircle is reviewing this.',
    Español: 'FourCircle está revisando esto.' },
  escalateToFourCircle: { English: 'Ask FourCircle to review', Español: 'Pedir revisión a FourCircle' },
  refundPolicyLabel: { English: 'Refund policy *', Español: 'Política de reembolso *' },
  refundPolicyHint: {
    English: 'Shown to buyers before they pay. You can make it more generous later, but not stricter.',
    Español: 'Se muestra a los compradores antes de pagar. Después puedes hacerla más generosa, pero no más estricta.' },
  policyFlexible: { English: 'Flexible', Español: 'Flexible' },
  policyFlexibleSub: {
    English: 'Full ticket refund up to 7 days before',
    Español: 'Reembolso completo del boleto hasta 7 días antes' },
  policyStandard: { English: 'Standard', Español: 'Estándar' },
  policyStandardSub: {
    English: 'Full ticket refund up to 48 hours before',
    Español: 'Reembolso completo del boleto hasta 48 horas antes' },
  policyNone: { English: 'No refunds', Español: 'Sin reembolsos' },
  policyNoneSub: {
    English: 'Except if you cancel or change the event',
    Español: 'Salvo si cancelas o cambias el evento' },
  reportEvent: { English: 'Report Event', Español: 'Reportar Evento' },
  whyReportingEvent: { English: 'Why are you reporting this event?', Español: '¿Por qué reportas este evento?' },
  sharePost: { English: 'Share Post', Español: 'Compartir Publicación' },
  repost: { English: 'Repost', Español: 'Republicar' },
  shareToFeed: { English: 'Share to your FourCircle feed', Español: 'Comparte en tu feed de FourCircle' },
  sendVia: { English: 'Send via Messages, Mail & more', Español: 'Enviar por Mensajes, Correo y más' },
  fetchingPreview: { English: 'Fetching link preview...', Español: 'Obteniendo vista previa del enlace...' },

  // Events screen
  nearbyEventsTitle: { English: 'Nearby Events', Español: 'Eventos Cercanos' },
  filterEvents: { English: 'Filter Events', Español: 'Filtrar Eventos' },
  filterByState: { English: 'Filter by State', Español: 'Filtrar por Estado' },
  applyFilter: { English: 'Apply Filter', Español: 'Aplicar Filtro' },
  clearAllCaps: { English: 'Clear All', Español: 'Borrar Todo' },
  clear: { English: 'Clear', Español: 'Borrar' },

  // Claim church
  verifyYourRole: { English: 'Verify Your Role', Español: 'Verifica Tu Rol' },
  yourRoleAtChurch: { English: 'Your role at the church', Español: 'Tu rol en la iglesia' },
  churchWebsiteOrEmail: { English: 'Church website or official email', Español: 'Sitio web o correo oficial de la iglesia' },
  churchSignBulletin: { English: 'Church sign, bulletin, or letterhead', Español: 'Letrero, boletín o membrete de la iglesia' },
  uploadPhoto: { English: 'Upload Photo', Español: 'Subir Foto' },
  submitForVerification: { English: 'Submit for Verification', Español: 'Enviar para Verificación' },
  yesClaimChurch: { English: 'Yes, Claim This Church', Español: 'Sí, Reclamar Esta Iglesia' },
  searchAgain: { English: 'Search Again', Español: 'Buscar de Nuevo' },
  verificationSubmitted: { English: 'Verification Submitted!', Español: '¡Verificación Enviada!' },
  youllBeNotified: { English: "You'll be notified", Español: 'Se te notificará' },
  viaEmailAndApp: { English: 'Via email and app notification', Español: 'Por correo y notificación de la app' },
  helpUsConfirm: { English: 'Help us confirm you represent ', Español: 'Ayúdanos a confirmar que representas a ' },
  thankYouClaiming: { English: 'Thank you for claiming ', Español: 'Gracias por reclamar ' },
  // The sentence that follows the church name on the submitted screen. It was
  // written straight into the JSX, so a church reading in Spanish got a
  // Spanish thank-you and then this in English. Phrased to match
  // churchVerificationNote, which already said the same thing in both.
  claimReviewWindow: {
    English: 'FourCircle will review your submission within 3–5 business days.',
    Español: 'FourCircle revisará tu solicitud en un plazo de 3 a 5 días hábiles.' },
  // The value beside the "Review period" label on the same screen.
  threeToFiveBusinessDays: {
    English: '3–5 business days',
    Español: '3 a 5 días hábiles' },
  // And the one on the verify step, before the claim is sent.
  weReviewAllClaims: {
    English: 'We review all claims within 3–5 business days.',
    Español: 'Revisamos todas las solicitudes en un plazo de 3 a 5 días hábiles.' },

  // Final pass
  connectWithChurches: { English: 'Connect with churches and believers to see their posts here', Español: 'Conéctate con iglesias y creyentes para ver sus publicaciones aquí' },
  filterChurches: { English: 'Filter Churches', Español: 'Filtrar Iglesias' },
  resetAll: { English: 'Reset All', Español: 'Restablecer Todo' },
  applyFilters: { English: 'Apply Filters', Español: 'Aplicar Filtros' },
  ministriesAmenities: { English: 'Ministries & Amenities', Español: 'Ministerios y Comodidades' },
  scripturesTestimonies: { English: 'Scriptures, testimonies, and reflections you share will appear here', Español: 'Las escrituras, testimonios y reflexiones que compartas aparecerán aquí' },
  churchNotListedYet: { English: "Your church isn't on FourCircle yet. Add it to our directory.", Español: 'Tu iglesia aún no está en FourCircle. Añádela a nuestro directorio.' },
  fullProfileUnlocked: { English: 'Full church profile unlocked with verified badge', Español: 'Perfil completo de iglesia desbloqueado con insignia verificada' },
  confirmClaimChurch: { English: 'Please confirm this is the church you want to claim.', Español: 'Confirma que esta es la iglesia que deseas reclamar.' },
  provideOneOfFollowing: { English: 'Provide one of the following to verify your affiliation', Español: 'Proporciona uno de los siguientes para verificar tu afiliación' },
  searchForYourChurch: { English: "Search for your church to claim it. If it's not listed, we'll add it.", Español: 'Busca tu iglesia para reclamarla. Si no aparece, la añadiremos.' },
  uploadPhotoOfSign: { English: 'Upload a photo of your church sign, bulletin, or letterhead', Español: 'Sube una foto del letrero, boletín o membrete de tu iglesia' },
  noCommentsYet: { English: 'No comments yet', Español: 'Aún no hay comentarios' },
  beFirstToShare: { English: 'Be the first to share your thoughts', Español: 'Sé el primero en compartir tus pensamientos' },
  tapToChangeChurchPhoto: { English: "Tap to change your church's profile photo", Español: 'Toca para cambiar la foto de perfil de tu iglesia' },
  anyFutureDate: { English: 'Any future date · Any CVV · Any ZIP', Español: 'Cualquier fecha futura · Cualquier CVV · Cualquier código postal' },
  paypalProceed: { English: 'Proceed below with your PayPal account to complete your purchase.', Español: 'Continúa abajo con tu cuenta de PayPal para completar tu compra.' },
  dateAndTime: { English: 'Date & Time', Español: 'Fecha y Hora' },
  speakersAndGuests: { English: 'Speakers & Guests', Español: 'Oradores e Invitados' },
  savePreferences: { English: 'Save Preferences', Español: 'Guardar Preferencias' },
  ex301: { English: 'Theme', Español: 'Tema' },
  ex302: { English: 'Private', Español: 'Privado' },
  ex303: { English: 'You\'re already registered for this event.', Español: 'Ya estás registrado en este evento.' },
  ex304: { English: '1. Create your profile\\n2. Find churches near you\\n3. Join events and connect with your community\\n4. Share posts and grow in faith together!', Español: '1. Crea tu perfil\\n2. Encuentra iglesias cerca de ti\\n3. Únete a eventos y conecta con tu comunidad\\n4. ¡Comparte publicaciones y crece en la fe!' },
  sx201: { English: 'Delete Account', Español: 'Eliminar Cuenta' },
  sx202: { English: 'This permanently deletes your profile and data from this device and signs you out. This cannot be undone.', Español: 'Esto elimina permanentemente tu perfil y datos de este dispositivo y cierra tu sesión. No se puede deshacer.' },
  sx203: { English: 'Coming Soon', Español: 'Próximamente' },
  sx204: { English: 'Two-factor authentication is in development and will be available in a future update.', Español: 'La autenticación de dos factores está en desarrollo y estará disponible en una futura actualización.' },

  // Deep-scan pass: alerts, toasts, placeholders, and config-array labels
  dx1: { English: 'Reported', Español: 'Reportado' },
  dx2: { English: 'Thank you for letting us know. Our team will review this post.', Español: 'Gracias por avisarnos. Nuestro equipo revisará esta publicación.' },
  dx3: { English: 'Are you sure you want to delete this post? This cannot be undone.', Español: '¿Seguro que quieres eliminar esta publicación? Esto no se puede deshacer.' },
  dx4: { English: 'Check this out on FourCircle', Español: 'Mira esto en FourCircle' },
  dx5: { English: 'Add Photo', Español: 'Añadir Foto' },
  dx6: { English: 'Delete Photo?', Español: '¿Eliminar Foto?' },
  dx7: { English: 'No address set', Español: 'Sin dirección' },
  dx8: { English: 'No email set', Español: 'Sin correo' },
  dx9: { English: 'No phone number set', Español: 'Sin número de teléfono' },
  dx10: { English: 'No website set', Español: 'Sin sitio web' },
  dx11: { English: 'Permission needed', Español: 'Permiso necesario' },
  dx12: { English: 'Choose a photo source', Español: 'Elige una fuente de foto' },
  dx13: { English: 'Edit your profile to add a phone number.', Español: 'Edita tu perfil para añadir un número de teléfono.' },
  dx14: { English: 'Edit your profile to add a website.', Español: 'Edita tu perfil para añadir un sitio web.' },
  dx15: { English: 'Edit your profile to add an address.', Español: 'Edita tu perfil para añadir una dirección.' },
  dx16: { English: 'Edit your profile to add an email.', Español: 'Edita tu perfil para añadir un correo.' },
  dx17: { English: 'Please allow access to your photo library.', Español: 'Permite el acceso a tu biblioteca de fotos.' },
  dx18: { English: 'Please allow camera access.', Español: 'Permite el acceso a la cámara.' },
  dx19: { English: 'This photo will be removed from your Faith Gallery', Español: 'Esta foto se eliminará de tu Galería de Fe' },
  dx20: { English: 'Camera', Español: 'Cámara' },
  dx21: { English: 'Photo Library', Español: 'Biblioteca de Fotos' },
  dx22: { English: 'No phone number available', Español: 'Número de teléfono no disponible' },
  dx23: { English: 'No website available', Español: 'Sitio web no disponible' },
  dx24: { English: 'Event Published! 🎉', Español: '¡Evento Publicado! 🎉' },
  dx25: { English: 'Saved as Draft', Español: 'Guardado como Borrador' },
  dx26: { English: 'Find it in Settings → My Events', Español: 'Encuéntralo en Configuración → Mis Eventos' },
  dx27: { English: 'View Events', Español: 'Ver Eventos' },
  dx28: { English: 'Connect Stripe', Español: 'Conectar Stripe' },
  dx29: { English: 'No Balance', Español: 'Sin Saldo' },
  dx30: { English: 'You have no available balance to withdraw.', Español: 'No tienes saldo disponible para retirar.' },
  dx31: { English: 'You will be redirected to Stripe to connect your account.', Español: 'Serás redirigido a Stripe para conectar tu cuenta.' },
  dx32: { English: 'Saved!', Español: '¡Guardado!' },
  dx33: { English: 'Your church profile has been updated.', Español: 'Tu perfil de iglesia ha sido actualizado.' },
  dx34: { English: 'Your profile has been updated.', Español: 'Tu perfil ha sido actualizado.' },
  dx35: { English: 'Invalid price', Español: 'Precio inválido' },
  dx36: { English: 'Title required', Español: 'Título requerido' },
  dx37: { English: 'Please enter a valid ticket price.', Español: 'Ingresa un precio de boleto válido.' },
  dx38: { English: 'Please enter an event title.', Español: 'Ingresa un título para el evento.' },
  dx39: { English: 'Your event has been updated.', Español: 'Tu evento ha sido actualizado.' },
  dx40: { English: 'Added!', Español: '¡Añadido!' },
  dx41: { English: 'Already Attending', Español: 'Ya Asistiendo' },
  dx42: { English: 'Could not add to calendar.', Español: 'No se pudo añadir al calendario.' },
  dx43: { English: 'No calendar found', Español: 'No se encontró calendario' },
  dx44: { English: 'Select users', Español: 'Selecciona usuarios' },
  dx45: { English: 'Event added to your calendar.', Español: 'Evento añadido a tu calendario.' },
  dx136: { English: 'Open Calendar', Español: 'Abrir Calendario' },
  dx137: { English: 'Register first', Español: 'Regístrate primero' },
  dx138: { English: 'Get a ticket for this event and it can go in your calendar.', Español: 'Consigue una entrada para este evento y podrá ir en tu calendario.' },
  dx139: { English: 'Could not register', Español: 'No se pudo registrar' },
  dx140: { English: 'This is a sample event and cannot be registered for.', Español: 'Este es un evento de muestra y no se puede registrar.' },
  soldOut: { English: 'Sold out', Español: 'Agotado' },
  found: { English: 'found', Español: 'encontrados' },
  viewEventOnFourCircle: { English: 'View event on FourCircle →', Español: 'Ver evento en FourCircle →' },
  viewChurchOnFourCircle: { English: 'View church on FourCircle →', Español: 'Ver iglesia en FourCircle →' },
  googleReviews: { English: 'Google reviews', Español: 'reseñas de Google' },
  discoverBanner: { English: 'Believers from all 50 states · Join the conversation', Español: 'Creyentes de los 50 estados · Únete a la conversación' },
  capacity: { English: 'Capacity', Español: 'Capacidad' },
  // Shown where a cancelled event is opened from an old link or a share.
  eventCancelled: { English: 'Cancelled', Español: 'Cancelado' },
  // Giving up a free seat. Not a refund: nothing was paid.
  cancelRegistration: { English: 'Cancel my registration', Español: 'Cancelar mi inscripción' },
  cancelRegistrationMsg: {
    English: 'Your spot goes back so someone else can take it. This cannot be undone.',
    Español: 'Tu lugar vuelve a estar disponible para otra persona. Esto no se puede deshacer.' },
  registrationCancelled: { English: 'Registration cancelled', Español: 'Inscripción cancelada' },
  seatGivenBack: {
    English: 'Your spot is free again.',
    Español: 'Tu lugar está libre de nuevo.' },
  // Shown when the server refuses a delete, which it does for anyone who is
  // not the organiser.
  couldNotDelete: { English: 'Could not delete it', Español: 'No se pudo eliminar' },
  onlyCreatorDeletes: {
    English: 'Only the account that created this event can delete it.',
    Español: 'Solo la cuenta que creó este evento puede eliminarlo.' },
  eventCancelledNote: {
    English: 'This event has been cancelled.',
    Español: 'Este evento ha sido cancelado.' },
  // ── Six tickets per person, per event (46_tickets_per_user.sql) ──
  // {max}, {n} and {held} are replaced with numbers at runtime.
  ticketLimitReached: {
    English: 'You can buy up to {max} tickets for this event.',
    Español: 'Puedes comprar hasta {max} entradas para este evento.' },
  ticketsYouHold: {
    English: 'You already have {held} of {max} tickets for this event.',
    Español: 'Ya tienes {held} de {max} entradas para este evento.' },
  oneTicketLeft: {
    English: 'Only 1 ticket left',
    Español: 'Solo queda 1 entrada' },
  ticketsLeft: {
    English: 'Only {n} tickets left',
    Español: 'Solo quedan {n} entradas' },
  churchNotListedAddIt: { English: 'My church isn\u2019t listed — Add it', Español: 'Mi iglesia no aparece — Añadirla' },
  churchAlreadyListed: { English: 'Your church is already listed on FourCircle. Claim it as the official account.', Español: 'Tu iglesia ya aparece en FourCircle. Reclámala como la cuenta oficial.' },
  photoRemovedFromGallery: { English: 'This photo will be removed from your Faith Gallery.', Español: 'Esta foto se quitará de tu Galería de Fe.' },
  photoRemovedFromGalleryAndPost: { English: 'This photo will be removed from your Faith Gallery and from the Community post it was shared in.', Español: 'Esta foto se quitará de tu Galería de Fe y de la publicación de Comunidad donde se compartió.' },
  dx46: { English: 'Please select at least one person.', Español: 'Selecciona al menos una persona.' },
  dx47: { English: 'Email Sent!', Español: '¡Correo Enviado!' },
  dx48: { English: 'Invalid Email', Español: 'Correo Inválido' },
  dx49: { English: 'Check your inbox for your password reset link.', Español: 'Revisa tu bandeja de entrada para el enlace de restablecimiento.' },
  dx50: { English: 'Please enter a valid email address.', Español: 'Ingresa una dirección de correo válida.' },
  dx51: { English: 'Getting Started', Español: 'Primeros Pasos' },
  dx52: { English: 'Rate Us', Español: 'Califícanos' },
  dx53: { English: 'Our FAQ page is coming soon. In the meantime, reach out to Contact Support below with any questions!', Español: 'Nuestra página de preguntas frecuentes estará disponible pronto. Mientras tanto, ¡contacta a Soporte abajo con cualquier duda!' },
  dx54: { English: 'Spam', Español: 'Spam' },
  dx55: { English: 'Harassment or bullying', Español: 'Acoso o intimidación' },
  dx56: { English: 'Inappropriate content', Español: 'Contenido inapropiado' },
  dx57: { English: 'False or misleading information', Español: 'Información falsa o engañosa' },
  dx58: { English: 'Hate speech', Español: 'Discurso de odio' },
  dx59: { English: 'Other', Español: 'Otro' },
  dx60: { English: 'More', Español: 'Más' },
  dx61: { English: 'Today', Español: 'Hoy' },
  dx62: { English: 'This Week', Español: 'Esta Semana' },
  dx63: { English: 'This Month', Español: 'Este Mes' },
  dx64: { English: 'Free Events', Español: 'Eventos Gratuitos' },
  dx65: { English: 'In-Person', Español: 'Presencial' },
  dx66: { English: 'Online', Español: 'En Línea' },
  dx67: { English: 'Hybrid', Español: 'Híbrido' },
  dx68: { English: 'Conference', Español: 'Conferencia' },
  dx69: { English: 'Festival', Español: 'Festival' },
  dx70: { English: 'Workshop', Español: 'Taller' },
  dx71: { English: 'Revival', Español: 'Avivamiento' },
  dx72: { English: 'Service', Español: 'Servicio' },
  dx73: { English: 'Concert', Español: 'Concierto' },
  dx74: { English: 'Retreat', Español: 'Retiro' },
  dx75: { English: 'One-Time', Español: 'Una Vez' },
  dx76: { English: 'Weekly', Español: 'Semanal' },
  dx77: { English: 'Bi-Weekly', Español: 'Quincenal' },
  dx78: { English: 'Monthly', Español: 'Mensual' },
  dx79: { English: 'Yearly', Español: 'Anual' },
  dx80: { English: 'Parking Available', Español: 'Estacionamiento Disponible' },
  dx81: { English: 'Wheelchair Accessible', Español: 'Accesible para Sillas de Ruedas' },
  dx82: { English: 'Children Ministry', Español: 'Ministerio Infantil' },
  dx83: { English: 'Live Worship', Español: 'Alabanza en Vivo' },
  dx84: { English: 'Bible Study', Español: 'Estudio Bíblico' },
  dx85: { English: 'Youth Ministry', Español: 'Ministerio Juvenil' },
  dx86: { English: 'Online Services', Español: 'Servicios en Línea' },
  dx87: { English: 'Community Outreach', Español: 'Alcance Comunitario' },
  dx88: { English: 'Liked a post', Español: 'Le gustó una publicación' },
  dx89: { English: 'Commented on a post', Español: 'Comentó una publicación' },
  dx90: { English: 'Attending an event', Español: 'Asistiendo a un evento' },
  dx91: { English: 'Gross Revenue', Español: 'Ingresos Brutos' },
  dx92: { English: 'Net Revenue', Español: 'Ingresos Netos' },
  dx93: { English: 'Platform Fees', Español: 'Tarifas de la Plataforma' },
  dx94: { English: 'Total Events', Español: 'Eventos Totales' },
  dx95: { English: 'Pending Payout', Español: 'Pago Pendiente' },
  dx96: { English: 'Completed Payout', Español: 'Pago Completado' },
  dx97: { English: 'Bank Name', Español: 'Nombre del Banco' },
  dx100: { English: 'Light', Español: 'Claro' },
  dx101: { English: 'Dark', Español: 'Oscuro' },
  dx102: { English: 'System Default', Español: 'Predeterminado del Sistema' },
  dx103: { English: 'Instagram', Español: 'Instagram' },
  dx104: { English: 'What\'s on your heart?', Español: '¿Qué hay en tu corazón?' },
  dx105: { English: 'What\'s on your mind?', Español: '¿Qué estás pensando?' },
  dx106: { English: 'Add a comment (optional)', Español: 'Añade un comentario (opcional)' },
  dx107: { English: 'Add your thoughts...', Español: 'Añade tus pensamientos...' },
  dx108: { English: 'Add your thoughts about this event...', Español: 'Añade tus pensamientos sobre este evento...' },
  dx109: { English: 'Write a comment...', Español: 'Escribe un comentario...' },
  dx110: { English: 'Search by name, city, state, venue...', Español: 'Busca por nombre, ciudad, estado o lugar...' },
  dx111: { English: 'Church, city, ZIP or state', Español: 'Iglesia, ciudad, CP o estado' },
  dx112: { English: 'Search by church name or city...', Español: 'Busca por nombre de iglesia o ciudad...' },
  dx113: { English: 'Filter by city...', Español: 'Filtrar por ciudad...' },
  dx114: { English: 'Any additional information to help verify your claim...', Español: 'Información adicional para ayudar a verificar tu solicitud...' },
  dx115: { English: 'What is this event about?', Español: '¿De qué se trata este evento?' },
  dx116: { English: 'Tell people about your event...', Español: 'Cuéntale a la gente sobre tu evento...' },
  dx117: { English: 'Tell the community about your church...', Español: 'Cuéntale a la comunidad sobre tu iglesia...' },
  dx118: { English: 'Tell the community about yourself...', Español: 'Cuéntale a la comunidad sobre ti...' },
  dx119: { English: 'Anything else you\'d like to share...', Español: '¿Algo más que quieras compartir?' },
  dx120: { English: 'Any other information...', Español: 'Cualquier otra información...' },
  dx121: { English: 'Min. 8 characters', Español: 'Mín. 8 caracteres' },
  dx122: { English: 'Re-enter password', Español: 'Reingresa la contraseña' },
  dx123: { English: 'Enter your email address', Español: 'Ingresa tu correo electrónico' },
  dx124: { English: 'Event title', Español: 'Título del evento' },
  dx125: { English: 'Add a note (optional) — e.g. Main Worship Service', Español: 'Añade una nota (opcional) — ej. Servicio Principal' },
  dx126: { English: 'e.g. Youth Ministry, Bible Study...', Español: 'ej. Ministerio Juvenil, Estudio Bíblico...' },
  dx127: { English: 'e.g. Jan 15, 2026', Español: 'ej. 15 Ene, 2026' },
  dx128: { English: 'e.g. 3:00 PM', Español: 'ej. 3:00 PM' },
  dx129: { English: 'All ages, families welcome', Español: 'Todas las edades, familias bienvenidas' },
  dx130: { English: 'Free parking on site', Español: 'Estacionamiento gratuito en el lugar' },
  dx131: { English: 'Enter through main doors...', Español: 'Entra por las puertas principales...' },
  dx132: { English: 'Name', Español: 'Nombre' },
  dx133: { English: 'Role', Español: 'Rol' },
  dx134: { English: 'Worship', Español: 'Alabanza' },
  dx135: { English: 'Sunday 9AM & 11AM', Español: 'Domingo 9AM y 11AM' },

  // Other user's profile
  churchesShared: { English: 'Churches Shared', Español: 'Iglesias Compartidas' },
  sharedToFaithGallery: { English: 'Shared to Faith Gallery', Español: 'Compartido en la Galería de Fe' },

  // ── Added so the Spanish app stops showing English ─────────────────────
  // These are all strings the screens pass to tx(), which looks them up by
  // their English text. Without an entry tx() returns what it was given, so
  // every one of these read as English inside the Spanish app.
  esx1: { English: '1 seat left', Español: '1 asiento disponible' },
  esx2: { English: 'A post can have up to', Español: 'Una publicación puede tener hasta' },
  esx3: { English: 'Add more', Español: 'Añadir más' },
  esx4: { English: 'Add photos', Español: 'Añadir fotos' },
  esx5: { English: 'Apple Pay and cards are handled securely by Stripe. Your card details are never stored by FourCircle.', Español: 'Apple Pay y las tarjetas se procesan de forma segura con Stripe. FourCircle nunca guarda los datos de tu tarjeta.' },
  esx6: { English: 'At least 8 characters', Español: 'Al menos 8 caracteres' },
  esx7: { English: 'Block', Español: 'Bloquear' },
  esx8: { English: 'Blocked', Español: 'Bloqueado' },
  esx9: { English: 'Blocking is private — the other person is not told.', Español: 'Bloquear es privado: la otra persona no se entera.' },
  esx10: { English: 'Change Password', Español: 'Cambiar Contraseña' },
  esx11: { English: 'Choose a new password', Español: 'Elige una contraseña nueva' },
  esx12: { English: 'Complete Registration', Español: 'Completar Registro' },
  esx13: { English: 'Confirm new password', Español: 'Confirma la contraseña nueva' },
  esx14: { English: 'Connect with', Español: 'Conectar con' },
  esx15: { English: 'Connected', Español: 'Conectado' },
  esx16: { English: 'Could not delete account', Español: 'No se pudo eliminar la cuenta' },
  esx17: { English: 'Could not start checkout', Español: 'No se pudo iniciar el pago' },
  esx18: { English: 'Current password', Español: 'Contraseña actual' },
  esx19: { English: 'Delete comment', Español: 'Eliminar comentario' },
  esx20: { English: 'Edit comment', Español: 'Editar comentario' },
  esx21: { English: 'Enter your current password', Español: 'Ingresa tu contraseña actual' },
  esx22: { English: 'Enter your current password.', Español: 'Ingresa tu contraseña actual.' },
  esx23: { English: 'FourCircle needs location access to find churches near you. You can allow it in your phone settings.', Español: 'FourCircle necesita acceso a tu ubicación para encontrar iglesias cerca de ti. Puedes permitirlo en los ajustes de tu teléfono.' },
  esx24: { English: 'Hide passwords', Español: 'Ocultar contraseñas' },
  esx25: { English: 'It now sits at the top.', Español: 'Ahora aparece arriba.' },
  esx26: { English: 'Looking up addresses...', Español: 'Buscando direcciones...' },
  esx27: { English: 'Most liked', Español: 'Más gustados' },
  esx28: { English: 'Most recent', Español: 'Más recientes' },
  esx29: { English: 'Nearby churches are turned off. Turn on location in Settings to see churches around you.', Español: 'Las iglesias cercanas están desactivadas. Activa la ubicación en Ajustes para ver iglesias a tu alrededor.' },
  esx30: { English: 'New password', Español: 'Contraseña nueva' },
  esx31: { English: 'New password must be at least 8 characters.', Español: 'La contraseña nueva debe tener al menos 8 caracteres.' },
  esx32: { English: 'No churches found within 30 miles. Showing all churches instead.', Español: 'No se encontraron iglesias en 30 millas. Mostrando todas las iglesias.' },
  esx33: { English: 'No one is blocked', Español: 'No hay nadie bloqueado' },
  esx34: { English: 'No withdrawals yet', Español: 'Aún no hay retiros' },
  esx35: { English: 'Not enough seats', Español: 'No hay suficientes asientos' },
  esx36: { English: 'Nothing to post', Español: 'Nada que publicar' },
  esx37: { English: 'Notifies everyone who follows your church', Español: 'Notifica a todos los que siguen tu iglesia' },
  esx38: { English: 'OK', Español: 'OK' },
  esx39: { English: 'Once you connect a payout account and withdraw, your transfers will appear here.', Español: 'Cuando conectes una cuenta de pagos y hagas un retiro, tus transferencias aparecerán aquí.' },
  esx40: { English: 'Only the first', Español: 'Solo las primeras' },
  esx41: { English: 'Password changed', Español: 'Contraseña cambiada' },
  esx42: { English: 'Password updated', Español: 'Contraseña actualizada' },
  esx43: { English: 'Pay', Español: 'Pagar' },
  esx44: { English: 'Payment could not be verified', Español: 'No se pudo verificar el pago' },
  esx45: { English: 'Payment not completed', Español: 'Pago no completado' },
  esx46: { English: 'Payment unavailable', Español: 'Pago no disponible' },
  esx47: { English: 'Payments are not set up yet', Español: 'Los pagos aún no están configurados' },
  esx48: { English: 'Photo attached', Español: 'Foto adjunta' },
  esx49: { English: 'Photo limit reached', Español: 'Límite de fotos alcanzado' },
  esx50: { English: 'Pin to top', Español: 'Fijar arriba' },
  esx51: { English: 'Pinned', Español: 'Fijado' },
  esx52: { English: 'Please choose at least one person to invite.', Español: 'Elige al menos una persona para invitar.' },
  esx53: { English: 'Please try again.', Español: 'Inténtalo de nuevo.' },
  esx54: { English: 'Post as announcement', Español: 'Publicar como anuncio' },
  esx55: { English: 'Processing…', Español: 'Procesando…' },
  esx56: { English: 'Re-enter new password', Español: 'Vuelve a ingresar la contraseña nueva' },
  esx57: { English: 'Remove connection', Español: 'Eliminar conexión' },
  esx58: { English: 'Removed', Español: 'Eliminado' },
  esx59: { English: 'Report comment', Español: 'Reportar comentario' },
  esx60: { English: 'Saving…', Español: 'Guardando…' },
  esx61: { English: 'Search by name', Español: 'Buscar por nombre' },
  esx62: { English: 'Search for connections...', Español: 'Buscar conexiones...' },
  esx63: { English: 'Select someone', Español: 'Selecciona a alguien' },
  esx64: { English: 'Send Invite', Español: 'Enviar Invitación' },
  esx65: { English: 'Set Password', Español: 'Establecer Contraseña' },
  esx66: { English: 'Share an update from the Community tab and it will appear here.', Español: 'Comparte una actualización desde la pestaña Comunidad y aparecerá aquí.' },
  esx67: { English: 'Show passwords', Español: 'Mostrar contraseñas' },
  esx68: { English: 'Something went wrong', Español: 'Algo salió mal' },
  esx69: { English: 'Thanks for telling us. Our team will take a look.', Español: 'Gracias por avisarnos. Nuestro equipo lo revisará.' },
  esx70: { English: 'The comment is back in order.', Español: 'El comentario volvió a su lugar.' },
  esx71: { English: 'The new passwords do not match.', Español: 'Las contraseñas nuevas no coinciden.' },
  esx72: { English: 'The passwords do not match.', Español: 'Las contraseñas no coinciden.' },
  esx73: { English: 'Their posts and comments will be visible to you again.', Español: 'Volverás a ver sus publicaciones y comentarios.' },
  esx74: { English: 'These do not match', Español: 'No coinciden' },
  esx75: { English: 'This build has no payment key configured. See PAYMENTS.md.', Español: 'Esta versión no tiene clave de pago configurada. Consulta PAYMENTS.md.' },
  esx76: { English: 'This cannot be undone.', Español: 'Esto no se puede deshacer.' },
  esx77: { English: 'This event filled up while you were registering.', Español: 'Este evento se llenó mientras te registrabas.' },
  esx78: { English: 'Unblock', Español: 'Desbloquear' },
  esx79: { English: 'Unblocked', Español: 'Desbloqueado' },
  esx80: { English: 'Unpin comment', Español: 'Dejar de fijar el comentario' },
  esx81: { English: 'Unpinned', Español: 'Ya no está fijado' },
  esx82: { English: 'Update the password you sign in with', Español: 'Actualiza la contraseña con la que inicias sesión' },
  esx83: { English: 'Use your new password next time you sign in.', Español: 'Usa tu contraseña nueva la próxima vez que inicies sesión.' },
  esx84: { English: 'When you block someone, their posts and comments disappear from FourCircle. They will show up here so you can undo it.', Español: 'Cuando bloqueas a alguien, sus publicaciones y comentarios desaparecen de FourCircle. Aparecerán aquí para que puedas deshacerlo.' },
  esx85: { English: 'Write something or add a photo.', Español: 'Escribe algo o añade una foto.' },
  esx86: { English: 'You are signed in from your email link. Pick a new password to finish.', Español: 'Iniciaste sesión desde el enlace de tu correo. Elige una contraseña nueva para terminar.' },
  esx87: { English: 'You are signed in with your new password.', Español: 'Iniciaste sesión con tu contraseña nueva.' },
  esx88: { English: 'You have no connections yet. Connect with people, or search for someone by name.', Español: 'Aún no tienes conexiones. Conecta con personas o busca a alguien por su nombre.' },
  esx89: { English: 'You stay signed in on this device. Other devices will need the new password.', Español: 'Sigues con la sesión iniciada en este dispositivo. Los demás dispositivos necesitarán la contraseña nueva.' },
  esx90: { English: 'You will no longer see posts from', Español: 'Ya no verás publicaciones de' },
  esx91: { English: 'You will no longer see their posts or comments anywhere in FourCircle. You can undo this in Settings.', Español: 'Ya no verás sus publicaciones ni comentarios en ninguna parte de FourCircle. Puedes deshacerlo en Ajustes.' },
  esx92: { English: 'You will now see posts from', Español: 'Ahora verás publicaciones de' },
  esx93: { English: 'You will stop seeing their posts in For You.', Español: 'Dejarás de ver sus publicaciones en Para Ti.' },
  esx94: { English: 'Your comment has been updated.', Español: 'Tu comentario se ha actualizado.' },
  esx95: { English: 'less', Español: 'menos' },
  esx96: { English: 'more', Español: 'más' },
  esx97: { English: 'people', Español: 'personas' },
  esx98: { English: 'person', Español: 'persona' },
  esx99: { English: 'photos', Español: 'fotos' },
  esx100: { English: 'seats left', Español: 'asientos disponibles' },
  esx101: { English: 'were added — a post can have up to', Español: 'se añadieron — una publicación puede tener hasta' },
  esx102: { English: 'Your account is suspended', Español: 'Tu cuenta está suspendida' },
  esx103: { English: 'You cannot post, comment or join events.', Español: 'No puedes publicar, comentar ni unirte a eventos.' },
  esx104: { English: 'You cannot post, comment or join events until', Español: 'No puedes publicar, comentar ni unirte a eventos hasta el' },
  esx105: { English: 'You can still sign in and read, and your tickets are safe.', Español: 'Puedes seguir iniciando sesión y leyendo, y tus entradas están a salvo.' },
  esx106: { English: 'If you think this is a mistake, reply to any FourCircle email and a person will read it.', Español: 'Si crees que es un error, responde a cualquier correo de FourCircle y una persona lo leerá.' },
  esx107: { English: 'You can post again after', Español: 'Podrás volver a publicar después del' },
  esx108: { English: 'You cannot post while your account is suspended.', Español: 'No puedes publicar mientras tu cuenta esté suspendida.' },

  // ── Auth errors ─────────────────────────────────────────────────────────
  // Every sign-in and sign-up failure reaches the screen as an English
  // sentence built in src/lib/auth.ts, which is not a component and cannot
  // call t(). The screens pass it through tx() instead, so these are the
  // exact strings readable() returns — change one there and change it here.
  ax1: { English: 'That email and password do not match — or the account has not been confirmed yet. Check your inbox for a confirmation link.', Español: 'Ese correo y contraseña no coinciden — o la cuenta aún no se ha confirmado. Revisa tu bandeja de entrada para encontrar el enlace de confirmación.' },
  ax2: { English: 'Check your inbox for a confirmation link, then sign in.', Español: 'Revisa tu bandeja de entrada para encontrar el enlace de confirmación y luego inicia sesión.' },
  ax3: { English: 'An account already exists for that email.', Español: 'Ya existe una cuenta con ese correo electrónico.' },
  ax4: { English: 'Password must be at least 6 characters.', Español: 'La contraseña debe tener al menos 6 caracteres.' },
  ax5: { English: 'Too many attempts. Try again in a few minutes.', Español: 'Demasiados intentos. Inténtalo de nuevo en unos minutos.' },
  ax6: { English: 'Could not reach the server. Check your connection.', Español: 'No se pudo conectar con el servidor. Revisa tu conexión.' },
  ax7: { English: 'The app is not connected to its server yet.', Español: 'La aplicación aún no está conectada a su servidor.' },
  ax8: { English: 'The phone could not reach the server. Check your connection and try again.', Español: 'El teléfono no pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.' },

  // Checks the auth screens make before calling the server at all.
  ax9:  { English: 'Please enter your password.', Español: 'Introduce tu contraseña.' },
  ax10: { English: 'Please enter your first and last name.', Español: 'Introduce tu nombre y apellido.' },
  ax11: { English: 'Please enter your church name.', Español: 'Introduce el nombre de tu iglesia.' },
  ax12: { English: 'Password must be at least 8 characters.', Español: 'La contraseña debe tener al menos 8 caracteres.' },
  ax13: { English: 'Account created. Check your email for a confirmation link, then sign in.', Español: 'Cuenta creada. Revisa tu correo para encontrar el enlace de confirmación y luego inicia sesión.' },
  ax14: { English: 'Signing in…', Español: 'Iniciando sesión…' },
  ax15: { English: 'Creating account…', Español: 'Creando cuenta…' },
  ax16: { English: 'Continue to Claim Church', Español: 'Continuar para reclamar la iglesia' },
  ax17: { English: 'Create Account', Español: 'Crear cuenta' },
  ax18: { English: 'Link problem', Español: 'Problema con el enlace' },
  ax19: { English: 'You are not signed in.', Español: 'No has iniciado sesión.' },
  ax20: { English: 'That is already your password.', Español: 'Esa ya es tu contraseña.' },
  ax21: { English: 'Your current password is not correct.', Español: 'Tu contraseña actual no es correcta.' },
  ax22: { English: 'This reset link is no longer valid. Request a new one.', Español: 'Este enlace de restablecimiento ya no es válido. Solicita uno nuevo.' },

  // The verse on the sign-in and sign-up screens. Jeremiah 29:11 in the
  // register the English uses — the book's name is Jeremías in Spanish, so
  // leaving the reference alone would have been its own small wrongness.
  ax23: { English: '"For I know the plans I have for you," declares the Lord.', Español: '"Porque yo sé muy bien los planes que tengo para ustedes", afirma el Señor.' },
  ax24: { English: '— Jeremiah 29:11', Español: '— Jeremías 29:11' },
  ax25: { English: '"For I know the plans I have for you," declares the Lord. — Jeremiah 29:11', Español: '"Porque yo sé muy bien los planes que tengo para ustedes", afirma el Señor. — Jeremías 29:11' },
  ax26: { English: 'Jeremiah 29:11', Español: 'Jeremías 29:11' },

  // Example text inside the sign-up and profile forms. A Spanish form that
  // hints "John" and "Grace Community Church" is still telling you it was
  // written for someone else.
  ax27: { English: 'John', Español: 'Juan' },
  ax28: { English: 'Doe', Español: 'Pérez' },
  ax29: { English: 'Grace Community Church', Español: 'Iglesia Comunidad de Gracia' },
  ax30: { English: 'First', Español: 'Nombre' },
  ax31: { English: 'Last', Español: 'Apellido' },

  // ── Long copy on the about, claim and edit screens ──────────────────────
  // Named rather than looked up by its English, for the reason the legal
  // block above gives: a paragraph is too long to read as a lookup key.
  aboutTagline: {
    English: '"Connecting believers, one church at a time."',
    Español: '"Conectando creyentes, una iglesia a la vez."' },
  aboutMission: {
    English: "FourCircle exists to help believers find their spiritual home. We connect people with churches, faith communities, and events that align with their values and beliefs. Whether you're new to an area or searching for a church home, FourCircle makes it easy to discover, connect, and grow in faith.",
    Español: 'FourCircle existe para ayudar a los creyentes a encontrar su hogar espiritual. Conectamos a las personas con iglesias, comunidades de fe y eventos que se alinean con sus valores y creencias. Ya sea que seas nuevo en la zona o estés buscando una iglesia donde congregarte, FourCircle facilita descubrir, conectar y crecer en la fe.' },
  aboutCopyright: {
    English: '© 2026 FourCircle. All rights reserved.',
    Español: '© 2026 FourCircle. Todos los derechos reservados.' },
  claimReviewNotice: {
    English: "FourCircle reviews all church claims within 3–5 business days. You'll receive an email and app notification when approved.",
    Español: 'FourCircle revisa todas las reclamaciones de iglesias en un plazo de 3 a 5 días hábiles. Recibirás un correo electrónico y una notificación en la aplicación cuando se apruebe.' },
  registerReviewNotice: {
    English: 'FourCircle reviews all new church submissions within 3–5 business days. Your church will appear in search results once approved.',
    Español: 'FourCircle revisa todas las nuevas solicitudes de iglesias en un plazo de 3 a 5 días hábiles. Tu iglesia aparecerá en los resultados de búsqueda una vez aprobada.' },
  quickEditNote: {
    English: "Note: this quick-edit updates the core event details. Venue, speakers, and agenda aren't editable here yet.",
    Español: 'Nota: esta edición rápida actualiza los detalles principales del evento. El lugar, los oradores y la agenda aún no se pueden editar aquí.' },

  // ── Short UI strings the screens pass to tx() ───────────────────────────
  // Field labels are stored without their trailing asterisk and the screens
  // append it. The asterisk means "required" in both languages; it is
  // punctuation, not copy, and keeping it out means "Church Name" is one
  // entry serving both the label and anything else that names the field.
  ux1: { English: 'or share outside FourCircle', Español: 'o comparte fuera de FourCircle' },
  ux2: { English: 'All Regions', Español: 'Todas las regiones' },
  ux3: { English: '(optional but recommended)', Español: '(opcional pero recomendado)' },
  ux4: { English: '(optional)', Español: '(opcional)' },
  ux5: { English: '(Optional)', Español: '(Opcional)' },
  ux6: { English: 'edited', Español: 'editado' },
  ux7: { English: 'Edited', Español: 'Editado' },
  ux8: { English: 'Required', Español: 'Obligatorio' },
  ux9: { English: 'Event Title', Español: 'Título del evento' },
  ux10: { English: 'Event Type', Español: 'Tipo de evento' },
  ux11: { English: 'Event Schedule', Español: 'Programa del evento' },
  ux12: { English: 'Event Summary', Español: 'Resumen del evento' },
  ux13: { English: 'What Will Happen', Español: 'Qué sucederá' },
  ux14: { English: 'Target Audience', Español: 'Público objetivo' },
  ux15: { English: 'Organizer', Español: 'Organizador' },
  ux16: { English: 'Venue Name', Español: 'Nombre del lugar' },
  ux17: { English: 'Street Address', Español: 'Dirección' },
  ux18: { English: 'Start typing an address...', Español: 'Empieza a escribir una dirección...' },
  ux19: { English: 'City', Español: 'Ciudad' },
  ux20: { English: 'State / Prov', Español: 'Estado / Prov' },
  ux21: { English: 'Postal', Español: 'Código postal' },
  ux22: { English: 'Parking', Español: 'Estacionamiento' },
  ux23: { English: 'Venue Instructions', Español: 'Instrucciones del lugar' },
  ux24: { English: 'Venue Map / Layout', Español: 'Mapa / Plano del lugar' },
  ux25: { English: 'Platform', Español: 'Plataforma' },
  ux26: { English: 'Livestream URL', Español: 'URL de transmisión en vivo' },
  ux27: { English: 'Meeting URL', Español: 'URL de la reunión' },
  ux28: { English: 'No limit', Español: 'Sin límite' },
  ux29: { English: 'Currency', Español: 'Moneda' },
  ux30: { English: 'Your Role', Español: 'Tu función' },
  ux31: { English: 'About / Bio', Español: 'Acerca de / Biografía' },
  ux32: { English: 'About / Description', Español: 'Acerca de / Descripción' },
  ux33: { English: 'Tap + to create your first event', Español: 'Toca + para crear tu primer evento' },
  ux34: { English: 'View Event', Español: 'Ver evento' },
  ux35: { English: 'View Church', Español: 'Ver iglesia' },
  ux36: { English: 'Women of Purpose Conference', Español: 'Conferencia Mujeres de Propósito' },
  ux37: { English: 'Enter valid price', Español: 'Introduce un precio válido' },
  ux38: { English: '(one per line)', Español: '(uno por línea)' },
  ux39: { English: 'Seats available. Leave blank for no limit.', Español: 'Asientos disponibles. Déjalo en blanco para no poner límite.' },

  // ── A claimed church's photos ───────────────────────────────────────────
  photosAfterApproval: {
    English: 'You can add and remove photos once your claim is approved.',
    Español: 'Podrás añadir y quitar fotos una vez que se apruebe tu reclamación.' },
  photosNeedClaim: {
    English: 'Claim your church to manage its photos.',
    Español: 'Reclama tu iglesia para gestionar sus fotos.' },
  importedPhotoShown: {
    English: 'Existing listing photo',
    Español: 'Foto actual del directorio' },
  importedPhotoHidden: {
    English: 'Removed from the listing',
    Español: 'Quitada del directorio' },
  removeFromListing: { English: 'Remove from listing', Español: 'Quitar del directorio' },
  showAgain: { English: 'Show again', Español: 'Mostrar de nuevo' },
  galleryVisibleToEveryone: {
    English: 'These photos appear on your church page for everyone.',
    Español: 'Estas fotos aparecen en la página de tu iglesia para todos.' },
  ux40: { English: 'Not saved', Español: 'No se guardó' },
  ux41: { English: 'Partly saved', Español: 'Se guardó en parte' },
  ux42: { English: 'Not removed', Español: 'No se quitó' },
  ux43: { English: 'Those photos could not be uploaded. Check your connection and try again.', Español: 'No se pudieron subir esas fotos. Revisa tu conexión e inténtalo de nuevo.' },
  ux44: { English: 'Some photos could not be uploaded. Try adding the rest again.', Español: 'Algunas fotos no se pudieron subir. Intenta añadir las demás de nuevo.' },
  ux45: { English: 'That photo is still there. Check your connection and try again.', Español: 'Esa foto sigue ahí. Revisa tu conexión e inténtalo de nuevo.' },
  ux46: { English: 'That change did not reach the server. Check your connection and try again.', Español: 'Ese cambio no llegó al servidor. Revisa tu conexión e inténtalo de nuevo.' },
  ux47: { English: 'churches found', Español: 'iglesias encontradas' },
  ux48: { English: 'Google rating', Español: 'valoración de Google' },
  ux49: { English: 'tickets sold', Español: 'entradas vendidas' },
  addCover: { English: 'Add cover', Español: 'Añadir portada' },
  changeCover: { English: 'Change cover', Español: 'Cambiar portada' },
  privateWord: { English: 'Private', Español: 'Privado' },
  coverPhoto: { English: 'Cover photo', Español: 'Foto de portada' },
  tapToAddCover: { English: 'Tap to add a cover photo', Español: 'Toca para añadir una foto de portada' },
  removePhoto: { English: 'Remove photo', Español: 'Quitar foto' },
  ux50: { English: 'That photo could not be uploaded. Check your connection and try again.', Español: 'No se pudo subir esa foto. Revisa tu conexión e inténtalo de nuevo.' },
  notInDirectoryYet: {
    English: "This church isn't in our directory yet. You can still submit the claim and we'll review it, but photo editing needs a listing to attach to — we'll add one when we approve it.",
    Español: 'Esta iglesia aún no está en nuestro directorio. Puedes enviar la reclamación y la revisaremos, pero para editar fotos hace falta una ficha a la que asociarlas — la crearemos al aprobarla.' },

  // Payouts. An organiser setting up Stripe is reading about their own money,
  // which is the worst place to drop someone into a second language.
  payout01: {
    English: 'Checking with Stripe…',
    Español: 'Consultando con Stripe…' },
  payout02: {
    English: 'Connected — your events can take payments',
    Español: 'Conectado: tus eventos ya pueden recibir pagos' },
  payout03: {
    English: 'Could not open Stripe',
    Español: 'No se pudo abrir Stripe' },
  payout04: {
    English: 'Finish setting up payouts',
    Español: 'Termina de configurar los pagos' },
  payout05: {
    English: 'Paid out automatically',
    Español: 'Se paga automáticamente' },
  payout06: {
    English: 'Payouts not set up yet',
    Español: 'Aún no has configurado los pagos' },
  payout07: {
    English: 'Set up payouts',
    Español: 'Configurar pagos' },
  payout08: {
    English: 'Set up payouts in the Settings tab. Until then your events cannot sell tickets.',
    Español: 'Configura los pagos en la pestaña Ajustes. Hasta entonces tus eventos no pueden vender boletos.' },
  payout09: {
    English: 'Stripe is reviewing your details. This can take a day or two.',
    Español: 'Stripe está revisando tus datos. Esto puede tardar uno o dos días.' },
  payout10: {
    English: 'Stripe is still setting up transfers to your bank. Sales work; the money moves once that finishes.',
    Español: 'Stripe aún está configurando las transferencias a tu banco. Las ventas funcionan; el dinero se moverá cuando termine.' },
  payout11: {
    English: 'Stripe still needs',
    Español: 'Stripe todavía necesita' },
  payout12: {
    English: 'Ticket money goes straight to your Stripe account when someone buys, and Stripe transfers it to your bank on its own schedule. There is nothing to request here — check your Stripe dashboard for transfer dates.',
    Español: 'El dinero de los boletos va directo a tu cuenta de Stripe cuando alguien compra, y Stripe lo transfiere a tu banco según su propio calendario. Aquí no hay nada que solicitar: consulta las fechas de transferencia en tu panel de Stripe.' },
  payout13: {
    English: 'Transfers live in Stripe',
    Español: 'Las transferencias están en Stripe' },
  payout14: {
    English: 'Update your Stripe details',
    Español: 'Actualizar tus datos de Stripe' },
  payout15: {
    English: 'Where is my money?',
    Español: '¿Dónde está mi dinero?' },
  payout16: {
    English: 'Your money goes to your own Stripe account, so every transfer to your bank is listed there with its date and status. Open it from the Stripe button above.',
    Español: 'Tu dinero va a tu propia cuenta de Stripe, así que cada transferencia a tu banco aparece allí con su fecha y estado. Ábrela con el botón de Stripe de arriba.' },
  payout17: {
    English: 'Please try again.',
    Español: 'Inténtalo de nuevo.' },
  payout18: {
    English: 'Set up payouts first',
    Español: 'Primero configura los pagos' },
  payout19: {
    English: 'Nobody can buy a ticket until your Stripe account is connected. Tap to set it up — it takes a few minutes.',
    Español: 'Nadie podrá comprar un boleto hasta que conectes tu cuenta de Stripe. Toca para configurarla: tarda unos minutos.' },

  // The introduction's own controls. The copy on the cards lives further down,
  // with the cards; these are the buttons around them, which are also the words
  // the replay from Settings is listed under.
  onb09: {
    English: 'Skip',
    Español: 'Saltar' },
  onb10: {
    English: 'Next',
    Español: 'Siguiente' },
  onb13: {
    English: 'Done',
    Español: 'Listo' },
  onb14: {
    English: 'How FourCircle works',
    Español: 'Cómo funciona FourCircle' },
  onb15: {
    English: 'Get started',
    Español: 'Comenzar' },

  // The church profile's unfilled fields.
  chp01: {
    English: 'Not added yet',
    Español: 'Aún no agregado' },
  chp02: {
    English: "Add your church's info",
    Español: 'Agrega la información de tu iglesia' },
  chp03: {
    English: 'Address, phone, website and service times — so people can find you and know when to come.',
    Español: 'Dirección, teléfono, sitio web y horarios de culto, para que la gente pueda encontrarte y saber cuándo venir.' },

  // Two sentences that had been showing in English all along. They are written
  // with apostrophes, so they are written with double quotes, which is the one
  // shape the translation check could not see until now.
  hid01: {
    English: "Thanks for telling us. You won't see this post again.",
    Español: 'Gracias por avisarnos. No volverás a ver esta publicación.' },
  hid02: {
    English: "Thanks for telling us. You won't see this event again.",
    Español: 'Gracias por avisarnos. No volverás a ver este evento.' },
  near01: {
    English: "Couldn't load churches near you. Showing all churches instead.",
    Español: 'No se pudieron cargar las iglesias cercanas. Mostrando todas las iglesias.' },

  // The seven cards. The copy lives in src/lib/onboardingSlides.ts and reaches
  // the screen through tx(), which looks a line up by its English rather than
  // by a key, so every line of it needs an entry here or it shows in English.
  //
  // Scripture is Reina-Valera, not a translation of the English: a verse
  // somebody has known since childhood should arrive in the words they know it
  // in. There are two earlier drafts of these cards in the history; their
  // entries were removed rather than left here, because an unreachable line is
  // one more thing to read and one more place to look for a word that is wrong.
  card01: {
    English: "You've been invited into something special. An app rooted in faith.",
    Español: 'Has sido invitado a algo especial. Una app arraigada en la fe.' },
  card02: {
    English: 'Why we built this',
    Español: 'Por qué la creamos' },
  card03: {
    English: "No believer should be doing life alone. That's why FourCircle was built. We have more than 235,000 churches across all fifty states for you to search, whether you're looking for a church to finally call home or you're in town for the weekend and want somewhere to worship. All of it is here to help you find a house of God and for you to be in community.",
    Español: 'Ningún creyente debería vivir la vida en soledad. Por eso nació FourCircle. Tenemos más de 235,000 iglesias en los cincuenta estados para que busques, ya sea que estés buscando una iglesia a la que por fin llamar hogar o estés de paso el fin de semana y quieras un lugar donde adorar. Todo esto está aquí para ayudarte a encontrar una casa de Dios y para que estés en comunidad.' },
  card04: {
    English: 'Build friendships with other believers',
    Español: 'Forma amistades con otros creyentes' },
  card05: {
    English: "However long we've been walking with God, let's lift each other.",
    Español: 'Sea cual sea el tiempo que llevemos caminando con Dios, levantémonos unos a otros.' },
  bullet01: {
    English: 'Connect with one another',
    Español: 'Conéctense unos con otros' },
  bullet02: {
    English: 'Encourage one another',
    Español: 'Anímense unos a otros' },
  bullet03: {
    English: 'Be kind and loving to one another',
    Español: 'Sean amables y amorosos unos con otros' },
  bullet04: {
    English: 'Help one another',
    Español: 'Ayúdense unos a otros' },
  card06: {
    English: 'As iron sharpens iron, so one person sharpens another.',
    Español: 'Hierro con hierro se aguza; y así el hombre aguza el rostro de su amigo.' },
  card07: {
    English: 'Proverbs 27:17',
    Español: 'Proverbios 27:17' },
  card08: {
    English: 'This is more than churches',
    Español: 'Esto es más que iglesias' },
  card09: {
    English: 'We have events too!',
    Español: '¡También tenemos eventos!' },
  card10: {
    English: 'Join worship nights and fellowships happening near you. Meet new people. Stay connected with other believers. Have something to look forward to when the weekend comes. And if you want to create an event yourself, we are here to support you.',
    Español: 'Únete a noches de adoración y encuentros cerca de ti. Conoce gente nueva. Mantente conectado con otros creyentes. Ten algo que esperar con ilusión cuando llegue el fin de semana. Y si quieres crear un evento tú mismo, aquí estamos para apoyarte.' },
  card11: {
    English: 'Be bold and share your faith',
    Español: 'Sé valiente y comparte tu fe' },
  card12: {
    English: 'Someone needs to hear your story.',
    Español: 'Alguien necesita escuchar tu historia.' },
  card13: {
    English: 'You never know who is reading.',
    Español: 'Nunca sabes quién te está leyendo.' },
  bullet05: {
    English: 'Post your testimony',
    Español: 'Publica tu testimonio' },
  bullet06: {
    English: 'Share the scripture that carried you through',
    Español: 'Comparte el versículo que te sostuvo' },
  bullet07: {
    English: 'Send encouragement to someone who needs it today',
    Español: 'Envía ánimo a alguien que hoy lo necesita' },
  card14: {
    English: 'A holy and safe place',
    Español: 'Un lugar santo y seguro' },
  card15: {
    English: 'Let your heart be in good standing here.',
    Español: 'Que tu corazón esté en buena posición aquí.' },
  card16: {
    English: 'This app was built for good intentions only, and every post should reflect Christ. Let this be a place that honours Him.',
    Español: 'Esta app fue creada solo para buenas intenciones, y cada publicación debe reflejar a Cristo. Que este sea un lugar que lo honre a Él.' },
  card17: {
    English: 'Stand firm, walk boldly, be the salt.',
    Español: 'Mantente firme, camina con valentía, sé la sal.' },
  card18: {
    English: 'Now go. Find your church, find your people, and let God do the rest.',
    Español: 'Ahora ve. Encuentra tu iglesia, encuentra a tu gente, y deja que Dios haga el resto.' },
  card21: {
    English: 'You are the salt of the earth.',
    Español: 'Vosotros sois la sal de la tierra.' },
  card22: {
    English: 'Matthew 5:13',
    Español: 'Mateo 5:13' },
  card23: {
    English: 'For where two or three gather in my name, there am I with them.',
    Español: 'Porque donde están dos o tres congregados en mi nombre, allí estoy yo en medio de ellos.' },
  card24: {
    English: 'Matthew 18:20',
    Español: 'Mateo 18:20' },
  card25: {
    English: 'Not forsaking the assembling of ourselves together.',
    Español: 'No dejando de congregarnos.' },
  card26: {
    English: 'Hebrews 10:25',
    Español: 'Hebreos 10:25' },
  card27: {
    English: 'Let your light shine before others, that they may see your good deeds.',
    Español: 'Así alumbre vuestra luz delante de los hombres, para que vean vuestras buenas obras.' },
  card28: {
    English: 'Matthew 5:16',
    Español: 'Mateo 5:16' },
  card29: {
    English: 'Love is patient, love is kind. It does not envy, it does not boast, it is not proud.',
    Español: 'El amor es sufrido, es benigno; el amor no tiene envidia, no es jactancioso, no se envanece.' },
  card30: {
    English: '1 Corinthians 13:4',
    Español: '1 Corintios 13:4' },
  card31: {
    English: 'Welcome {name}',
    Español: 'Te damos la bienvenida, {name}' },
  card32: {
    English: 'Friend',
    Español: 'Amigo' },
};

// Reverse index so a raw English string can be translated directly. This is for
// text declared outside a component (config arrays, alert copy) where a key
// lookup isn't practical — tx('Bible Study') returns the Spanish equivalent.
const byEnglish: Record<string, Record<Lang, string>> = {};
for (const key in translations) {
  byEnglish[translations[key].English] = translations[key];
}

export function useTranslation() {
  const appSettings = useSettings();
  const lang: Lang = appSettings.appearance.language === 'Español' ? 'Español' : 'English';

  function t(key: keyof typeof translations): string {
    return translations[key]?.[lang] || translations[key]?.English || String(key);
  }

  /** Translate a raw English string; falls back to the original if untranslated. */
  function tx(english: string): string {
    if (!english) return english;
    return byEnglish[english]?.[lang] || english;
  }

  return { t, tx, lang };
}
