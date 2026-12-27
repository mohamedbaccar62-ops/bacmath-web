/**
 * Toutes les chaînes affichées à l'utilisateur (français uniquement).
 * Garder les textes ici permet d'ajouter l'arabe / RTL plus tard.
 */
export const fr = {
  app: {
    name: 'BacMath AI',
    tagline: 'Sujets et exercices de maths, type Bac — Sciences Expérimentales.',
  },

  common: {
    offline: 'Tu es hors ligne. Vérifie ta connexion.',
    delayed: 'Suivi en direct interrompu. On vérifie la progression toutes les 5 secondes.',
    loading: 'Chargement…',
    retry: 'Réessayer',
    cancel: 'Annuler',
    delete: 'Supprimer',
    close: 'Fermer',
    error: 'Erreur, réessaie.',
  },

  auth: {
    sendReset: 'Envoyer le lien de réinitialisation',
    signInTab: 'Connexion',
    signUpTab: 'Inscription',
    email: 'Adresse email',
    emailPlaceholder: 'ton.email@exemple.com',
    password: 'Mot de passe',
    passwordPlaceholder: '8 caractères minimum',
    passwordPlaceholderSignIn: 'Ton mot de passe',
    signIn: 'Se connecter',
    signUp: 'Créer mon compte',
    signingIn: 'Connexion…',
    signingUp: 'Création du compte…',
    forgotPassword: 'Mot de passe oublié ?',
    forgotSent:
      'Si un compte existe pour cette adresse, un email de réinitialisation vient d’être envoyé.',
    resetNeedsEmail: 'Saisis ton adresse email pour recevoir le lien.',
    signUpSuccess:
      'Compte créé. Vérifie ta boîte email pour confirmer ton adresse, puis connecte-toi.',
    passwordTooShort: 'Le mot de passe doit contenir au moins 8 caractères.',
    missingFields: 'Remplis l’adresse email et le mot de passe.',
    invalidEmail: 'Adresse email invalide.',
    errors: {
      invalidCredentials: 'Email ou mot de passe incorrect.',
      emailNotConfirmed: 'Ton email n’est pas encore confirmé. Vérifie ta boîte de réception.',
      userAlreadyExists: 'Un compte existe déjà avec cette adresse email.',
      weakPassword: 'Mot de passe trop faible : 8 caractères minimum.',
      rateLimited: 'Trop de tentatives. Réessaie dans quelques minutes.',
      signupDisabled: 'Les inscriptions sont fermées pour le moment.',
      generic: 'Une erreur est survenue. Réessaie.',
    },
  },

  nav: {
    newConversation: 'Nouvelle conversation',
    conversations: 'Conversations',
    noConversations: 'Aucune conversation pour le moment.',
    loadConversationsError: 'Impossible de charger les conversations.',
    untitledConversation: 'Sans titre',
    deleteConversation: 'Supprimer cette conversation ?',
    account: 'Mon compte',
    signOut: 'Déconnexion',
    openMenu: 'Ouvrir le menu',
    closeMenu: 'Fermer le menu',
  },

  credits: {
    one: 'crédit',
    many: 'crédits',
    value: (n: number) => `${n} ${n === 1 ? 'crédit' : 'crédits'}`,
    none: 'Plus de crédits',
    plans: 'Voir les formules',
    emptyPlans: '0 crédit · Formules',
    upcoming: 'Les formules arrivent bientôt. Tu pourras les comparer ici. Le paiement en ligne n’est pas encore disponible.',
    unknown: 'Crédits indisponibles',
  },

  chat: {
    headerTitle: 'Nouvelle conversation',
    track: 'Bac · Sciences expérimentales',
    emptyTitle: 'Bonjour ! On révise quoi aujourd’hui ?',
    emptySubtitle:
      'Choisis un exemple ou décris ton exercice pour obtenir un PDF type Bac.',
    examplesTitle: 'Essaie un exemple',
    conversationEmpty: 'Cette conversation est vide. Décris ton besoin ci-dessous.',
    conversationNotFound: 'Cette conversation est introuvable ou ne t’appartient pas.',
    newConversation: 'Démarrer une nouvelle conversation',
    /** Exemples pour un professeur : tous les types de document. */
    examples: [
      {
        title: 'Devoir · Suites numériques',
        description: 'Calcul de termes, monotonie et limite. Type Bac, corrigé inclus.',
        prefill: {
          type: 'Devoir',
          chapters: ['Suites numériques'],
          difficulty: 'Moyen',
          withSolution: true,
          points: 10,
          freeText: 'Trois questions progressives : calcul de termes, monotonie, limite.',
        },
      },
      {
        title: 'Examen complet · 4 exercices',
        description: 'Nombres complexes, intégrales, probabilités, espace. Barème sur 20.',
        prefill: {
          type: 'Examen complet',
          chapters: [
            'Nombres complexes',
            'Calcul intégral',
            'Probabilités',
            'Géométrie dans l’espace',
          ],
          difficulty: 'Type Bac',
          withSolution: true,
          points: 20,
          freeText: '',
        },
      },
      {
        title: 'Exercice · Fonction logarithme',
        description: 'Équations, dérivée et étude de fonction. Niveau difficile.',
        prefill: {
          type: 'Exercice',
          chapters: ['Fonction logarithme'],
          difficulty: 'Difficile',
          withSolution: true,
          points: 5,
          freeText: 'Inclure une équation logarithmique et un tableau de variations.',
        },
      },
    ],
    /** Exemples pour un étudiant : uniquement des exercices. */
    studentExamples: [
      {
        title: 'Nombres complexes',
        description: 'Forme exponentielle et racines n-ièmes.',
        prefill: {
          type: 'Exercice',
          chapters: ['Nombres complexes'],
          difficulty: 'Type Bac',
          withSolution: true,
          points: 5,
          freeText: 'Insiste sur la forme exponentielle et les racines n-ièmes de l’unité.',
        },
      },
      {
        title: 'Suites numériques',
        description: 'Monotonie et limite d’une suite.',
        prefill: {
          type: 'Exercice',
          chapters: ['Suites numériques'],
          difficulty: 'Moyen',
          withSolution: true,
          points: 5,
          freeText: 'Étudie la monotonie et la limite d’une suite définie par récurrence.',
        },
      },
      {
        title: 'Probabilités',
        description: 'Arbre pondéré et probabilités conditionnelles.',
        prefill: {
          type: 'Exercice',
          chapters: ['Probabilités'],
          difficulty: 'Type Bac',
          withSolution: true,
          points: 5,
          freeText: 'Arbre pondéré, probabilités conditionnelles et indépendance.',
        },
      },
    ],
  },

  composer: {
    type: 'Type',
    chapter: 'Chapitre',
    chapters: 'Chapitres',
    difficulty: 'Difficulté',
    withSolution: 'Avec corrigé détaillé',
    points: 'Points',
    auto: 'Auto',
    options: 'Options',
    customOptions: 'Options personnalisées',
    apply: 'Appliquer',
    placeholder: 'Précisions (facultatif) : thèmes, format, nombre de questions…',
    placeholderMobile: 'Décris ton besoin…',
    send: 'Envoyer',
    stop: 'Arrêter',
    stopping: 'Arrêt…',
    stopHint: 'Arrêter la génération en cours (crédit remboursé)',
    sendHint: 'Entrée pour envoyer, Maj+Entrée pour un retour à la ligne',
    lockTooltip: 'Réservé aux professeurs',
    lockedType: 'Réservé aux professeurs',
    tooLong: 'Ton texte est trop long (1500 caractères maximum).',
    activeJob: 'Une génération est déjà en cours.',
    counter: (n: number, max: number) => `${n} / ${max} caractères`,
  },

  jobs: {
    steps: {
      queued: 'En file d’attente…',
      searching: 'Recherche dans les sujets du Bac…',
      writing: 'Rédaction du sujet…',
      reviewing: 'Vérification des calculs…',
      compiling: 'Création du PDF…',
    },
    progress: 'Progression de la génération',
    step: (current: number, total: number) => `Étape ${current} sur ${total}`,
    canLeave: 'Tu peux quitter cette page, le résultat restera dans ta conversation.',
    timeout: 'La génération a dépassé 15 minutes. Ton crédit a été remboursé. Tu peux réessayer.',
    failed: 'La génération a échoué. Ton crédit a été remboursé.',
    cancelled: 'Génération arrêtée. Ton crédit a été remboursé.',
    failedNoDocument:
      'Je ne peux générer que des exercices de maths du Bac. Ton crédit a été remboursé.',
    points: (value: number) => String(value) + ' pts',
    pdfReady: 'Ton document est prêt',
    pdfMissing: 'Le PDF n’est pas disponible pour cette génération.',
    download: 'Télécharger le PDF',
    open: 'Ouvrir le PDF',
  },

  feedback: {
    question: 'Ce document t’a-t-il aidé ?',
    helpful: 'Utile',
    notHelpful: 'Pas utile',
    thanks: 'Merci pour ton avis',
    report: 'Signaler une erreur dans le corrigé',
    reasonsTitle: 'Qu’est-ce qui n’allait pas ?',
    reasons: {
      wrong_math: 'Calcul faux',
      unclear_correction: 'Corrigé pas clair',
      correction_too_short: 'Corrigé trop court',
      correction_too_long: 'Corrigé trop long',
      too_easy: 'Trop facile',
      too_hard: 'Trop difficile',
      bad_figure: 'Figure ou mise en page',
      other: 'Autre',
    },
    comment: 'Précisions (facultatif)',
    commentPlaceholder: 'Explique en quelques mots…',
    counter: (n: number, max: number) => `${n} / ${max} caractères`,
    send: 'Envoyer',
    sending: 'Envoi…',
    error: 'Impossible d’enregistrer ton avis. Réessaie.',
  },

  survey: {
    reward: 'Un court questionnaire pour +3 crédits',
    title: 'Aide-nous à améliorer l’app',
    body: 'Réponds honnêtement à quelques questions rapides et reçois 3 crédits gratuits. On veut ton avis sincère, même négatif.',
    answer: 'Répondre',
    later: 'Plus tard',
    close: 'Fermer',
    progress: 'Tes réponses',
    qMath: 'Les calculs te semblent-ils corrects ?',
    qLevel: 'Le niveau ressemble-t-il au vrai Bac ?',
    levels: {
      too_easy: 'Trop facile',
      right: 'Comme le Bac',
      too_hard: 'Trop difficile',
    },
    qCorrection: 'Le corrigé est-il clair ?',
    qDetail: 'Quel niveau de détail veux-tu dans le corrigé ?',
    details: {
      very_detailed: {
        title: 'Très détaillé',
        text: 'Très détaillé : chaque étape, même les calculs simples',
      },
      balanced: {
        title: 'Équilibré',
        text: 'Équilibré : comme un corrigé officiel du Bac',
      },
      concise: {
        title: 'Concis',
        text: 'Concis : méthode et résultats seulement',
      },
    },
    qWants: 'Que doit contenir le corrigé ?',
    wants: {
      course_recall: 'Rappel de la formule ou du cours',
      per_question_points: 'Barème par question',
      common_mistakes: 'Erreurs fréquentes à éviter',
      alt_method: 'Une méthode alternative',
      bac_writing_tips: 'Conseils de rédaction pour le Bac',
      result_check: 'Vérification du résultat',
    },
    qWouldUse: 'Utiliserais-tu cette app pour réviser ?',
    wouldUse: {
      yes: 'Oui',
      maybe: 'Peut-être',
      no: 'Non',
    },
    qImprove: 'Qu’est-ce qui manque ou t’a gêné dans le corrigé ou l’exercice ?',
    improvePlaceholder: 'Explique en quelques phrases ce qui manque ou te gêne…',
    improveCounter: (n: number, max: number) => `${n} / ${max} caractères`,
    improveMin: 'Ajoute quelques mots de plus (20 caractères minimum).',
    qRole: 'Tu es (optionnel)',
    roles: {
      student: 'Élève',
      teacher: 'Professeur',
    },
    contact: 'WhatsApp ou email (optionnel, pour te recontacter)',
    contactPlaceholder: 'Ton numéro ou ton email',
    submit: 'Envoyer mes réponses',
    submitting: 'Envoi…',
    privacy: 'Tes réponses servent uniquement à améliorer le service.',
    required: 'Réponds à toutes les questions obligatoires.',
    starLabel: (n: number) => `${n} sur 5`,
    results: {
      ok: 'Merci ! +3 crédits ajoutés',
      pending: 'Merci ! Ton avis sera vérifié, tes 3 crédits arrivent sous 24 h.',
      already_done: 'Tu as déjà répondu, merci.',
      not_eligible: 'Génère d’abord 2 documents.',
      too_short: 'Ajoute quelques mots de plus (20 caractères minimum).',
      low_quality:
        'Ta réponse semble trop courte ou répétitive. Explique en quelques phrases ce qui manque ou t’a gêné.',
      invalid: 'Une réponse est invalide, réessaie.',
      generic: 'Une erreur est survenue. Tes réponses sont gardées, réessaie.',
    },
  },

  account: {
    title: 'Mon compte',
    email: 'Email',
    role: 'Rôle',
    plan: 'Formule',
    credits: 'Crédits',
    roles: { student: 'Étudiant', prof: 'Professeur' },
    plans: {
      free: 'Gratuit (bêta)',
      student: 'Étudiant — 9 DT / mois',
      prof: 'Professeur — accès complet',
    },
    refill:
      'Pour recharger : paiement par virement ou D17, puis envoie le reçu à {contact}.',
    changePassword: 'Changer le mot de passe',
    newPassword: 'Nouveau mot de passe',
    confirmPassword: 'Confirme le mot de passe',
    savePassword: 'Enregistrer le mot de passe',
    savingPassword: 'Enregistrement…',
    passwordChanged: 'Mot de passe modifié.',
    passwordMismatch: 'Les deux mots de passe ne correspondent pas.',
    passwordSame: 'Choisis un mot de passe différent de l’actuel.',
    loadError: 'Impossible de charger ton profil.',
    backToChat: 'Retour à mes conversations',
  },

  errors: {
    no_credits: 'Tu n’as plus de crédits. Contacte-nous pour recharger.',
    active_job: 'Une génération est déjà en cours.',
    busy: 'Le serveur est occupé, réessaie dans une minute.',
    n8n_unreachable: 'Service momentanément indisponible. Crédit remboursé.',
    bad_prompt: 'Demande invalide : décris ton besoin en quelques mots.',
    unauthorized: 'Session expirée. Reconnecte-toi.',
    generic: 'Erreur, réessaie.',
  },

  config: {
    missing: 'Configuration manquante : VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY.',
    missingDetail:
      'Copie .env.example en .env, renseigne les deux variables Supabase, puis relance le serveur.',
  },
} as const;

export type ErrorKey = keyof typeof fr.errors;

export function jobErrorMessage(error: string | null): string {
  const [stage, reason] = (error ?? '').split(':');
  switch (stage) {
    case 'review_failed':
      if (reason === 'difficulty_mismatch') return 'Le niveau demandé n’a pas pu être respecté. Ton crédit a été remboursé.';
      if (reason === 'repeated_exercise') return 'Cet exercice a déjà été proposé. Ton crédit a été remboursé.';
      return 'La vérification du document a échoué. Ton crédit a été remboursé.';
    case 'compile_failed': return 'La création du PDF a échoué. Ton crédit a été remboursé.';
    case 'generation_failed':
    case 'n8n_unreachable': return 'Le générateur est indisponible. Ton crédit a été remboursé. Réessaie plus tard.';
    case 'timeout': return fr.jobs.timeout;
    case 'cancelled': return fr.jobs.cancelled;
    case 'no_document': return fr.jobs.failedNoDocument;
    default: return fr.jobs.failed;
  }
}
