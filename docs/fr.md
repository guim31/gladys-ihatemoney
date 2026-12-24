# I Hate Money

Vos budgets partagés [I Hate Money](https://ihatemoney.org) dans Gladys Assistant : qui doit quoi dans
chaque projet, le total dépensé, la dernière dépense, un déclencheur de scène à chaque nouvelle dépense,
et des actions de scène qui ajoutent une dépense ou lisent les soldes à voix haute.

Testée contre un vrai serveur I Hate Money, pas encore avec Gladys : vos retours sont bienvenus.

Non affiliée au projet I Hate Money.

## Ce que vous obtenez

- Un **appareil par projet** (jusqu'à trois) : le solde de chaque participant (positif : on lui doit
  de l'argent, négatif : il en doit), le total dépensé, la dernière dépense (description, montant,
  payeur) et son montant seul.
- Un **widget de tableau de bord** : les participants d'un projet, en vert quand on leur doit de
  l'argent et en rouge quand ils en doivent, avec le total dépensé et la dernière dépense.
- Un **déclencheur de scène** : une nouvelle dépense dans un projet, avec un filtre sur qui l'a payée.
- Deux **actions de scène** : ajouter une dépense (payée par un participant, pour certains ou pour
  tous), lire les soldes en une phrase à envoyer ou à lire à voix haute.

## Prérequis

- Gladys Assistant 5.1.0 ou plus récent.
- Un serveur I Hate Money joignable depuis Gladys : votre propre serveur (image Docker
  `ihatemoney/ihatemoney`, testée avec la version 7), ou l'instance publique `https://ihatemoney.org`.
- Pour chaque projet : son identifiant et son code d'accès, ou un lien d'invitation.

## Configuration

### Trouver l'identifiant et le code

- L'**identifiant** d'un projet est dans son adresse : dans `https://ihatemoney.org/coloc/`, c'est
  `coloc`. C'est aussi le nom tapé pour se connecter au projet.
- Le **code d'accès** (« code privé ») est le mot de passe du projet, choisi à sa création.
- Sans le code, un **lien d'invitation** convient aussi : dans le projet, **Inviter des gens →
  Partager un lien d'invitation**, copiez le lien (de la forme `https://.../coloc/join/WyJ...`) et
  collez-le à la place du code. L'identifiant peut alors rester vide. Le lien cesse de fonctionner
  quand le code d'accès du projet change.

Le code et le lien donnent un accès complet au projet : gardez-les comme un mot de passe.

### Réglages

- **Adresse du serveur** : l'adresse de l'interface web, port compris, par exemple
  `http://192.168.1.20:8000` ou `https://ihatemoney.org`. Sans `/api`.
- **Projets 1, 2 et 3** : l'identifiant et le code d'accès (ou lien d'invitation) de chaque projet.
  Les projets 2 et 3 sont facultatifs ; tous sont sur le même serveur.
- **Intervalle de lecture** : 2, 5 (par défaut), 15 ou 30 minutes. Chaque lecture coûte deux requêtes
  par projet.
- **Langue des noms et des phrases** : noms des fonctionnalités (figés à l'ajout d'un appareil) et
  phrases envoyées aux scènes.

Enregistrez, cliquez sur **Tester la connexion**, puis ajoutez les projets depuis l'onglet
**Découverte**.

## Appareils

| Fonctionnalité                 | Signification                                                |
| ------------------------------ | ------------------------------------------------------------ |
| _Nom d'un participant_         | Son solde : positif quand on lui doit, négatif quand il doit |
| Total dépensé                  | Somme des dépenses du projet (remboursements exclus)         |
| Dernière dépense               | Description, montant et payeur de la dernière dépense créée  |
| Montant de la dernière dépense | Son montant, dans la devise du projet                        |

Tous les montants sont dans la devise du projet. L'euro, le dollar et la livre ont leur unité dans
Gladys ; pour une autre devise (ou un projet sans devise), son code est ajouté au nom de l'appareil.
Les soldes sont ceux que calcule I Hate Money, arrondis au centime. Un participant désactivé garde sa
fonctionnalité : il peut encore devoir ou recevoir de l'argent.

Un participant ajouté plus tard au projet ajoute une fonctionnalité : Gladys propose alors **Mettre à
jour** sur l'appareil dans l'onglet **Découverte**.

## Widget de tableau de bord

Ajoutez le widget **Soldes I Hate Money** à un tableau de bord et choisissez le projet dans ses
réglages (vide : le premier projet configuré qui est ajouté à Gladys). Il montre les participants, les plus gros soldes d'abord
(huit au plus), le total dépensé, la dernière dépense et l'heure de la dernière lecture. Le total et la
dernière dépense peuvent être masqués dans les réglages du widget.

## Déclencheurs de scène

**I Hate Money : nouvelle dépense** se déclenche quand une dépense est ajoutée dans un projet, à la
lecture suivante (5 minutes par défaut). Filtres : le projet, et le nom du payeur (tel qu'écrit dans
I Hate Money). Informations transmises à la scène : description, montant, devise, payée par, pour qui,
projet, et une phrase toute faite (« Léo a payé « Pizza » dans Coloc : 36,90 €, pour tout le
monde. »).

Les remboursements ne le déclenchent pas, ni les dépenses ajoutées par l'action de scène de cette
intégration (une scène qui ajoute une dépense à chaque nouvelle dépense tournerait en boucle). Quand une
lecture trouve plus de cinq nouvelles dépenses d'un coup (un import, un long arrêt), seules les cinq
plus récentes déclenchent.

## Actions de scène

- **I Hate Money : ajouter une dépense** : le projet, une description, un montant (`12,50` ou
  `12.50`), le payeur (nom d'un participant) et, au besoin, les participants concernés, séparés par des
  virgules (vide : tous les participants actifs). La dépense est répartie par I Hate Money selon les
  parts des participants, datée du jour, dans la devise du projet. Les noms sont reconnus sans tenir
  compte des majuscules, et sans les accents quand aucun autre participant ne correspond. Résultat : une
  phrase, l'identifiant de la dépense et le montant.
- **I Hate Money : lire les soldes** : qui doit quoi dans un projet, ou dans tous les projets ajoutés
  (champ vide), en une phrase.

L'ajout d'une dépense est toujours permis : c'est ce que fait quiconque a le code du projet. La même
dépense envoyée deux fois en deux minutes (une scène lancée deux fois) est refusée. Quand le serveur ne
confirme pas une dépense (délai dépassé, erreur du serveur), elle n'est jamais renvoyée : vérifiez le
projet avant de recommencer.

## Exemples de scènes

- Quand une dépense est ajoutée dans « Coloc », envoyer sa phrase sur Telegram.
- Chaque dimanche soir, lire les soldes et les envoyer au foyer.
- Depuis un bouton, ajouter « Pain » pour 4,20 payé par vous, pour tout le monde.

## Confidentialité et données

L'intégration ne parle qu'au serveur dont vous donnez l'adresse, avec le code d'accès ou le jeton du
lien d'invitation. Gladys les garde dans sa configuration ; l'intégration ne les écrit jamais dans ses
journaux ni sur disque. Aucune redirection n'est suivie : les identifiants ne partent jamais vers une
autre adresse.

Dans `/data`, elle garde le plus grand identifiant de dépense vu dans chaque projet (pour qu'un
redémarrage ne déclenche rien deux fois) et les identifiants des dépenses ajoutées par son action de
scène dans la dernière semaine. Les journaux contiennent des identifiants de dépenses, des numéros de
projet (« project 1 ») et des types d'erreurs, jamais un identifiant de projet, un nom, un montant ni
une description. L'adresse e-mail de contact du projet n'est jamais gardée.

## Dépannage

- **« refuse l'identifiant ou le code privé »** : vérifiez les deux ; I Hate Money ne dit pas lequel
  est faux. Un lien d'invitation cesse de fonctionner quand le code d'accès change.
- **« ne répond pas comme un serveur I Hate Money »** : l'adresse est fausse, a un chemin en trop, ou
  redirige (par exemple de `http://` vers `https://`) : indiquez l'adresse finale.
- **« ne répond pas »** : le serveur est arrêté ou injoignable depuis Gladys ; les dernières valeurs
  sont gardées.
- **Un participant manque** : il a rejoint le projet après l'ajout de l'appareil : utilisez **Mettre à
  jour** dans l'onglet **Découverte**.
- **« est désactivé »** : I Hate Money refuse une dépense payée par ou pour un participant désactivé.

## Limites

- Jusqu'à trois projets, tous sur le même serveur.
- Une nouvelle dépense est vue à la lecture suivante, pas tout de suite (I Hate Money ne prévient pas).
- Le déclencheur ne vise que les nouvelles dépenses : une dépense modifiée ou supprimée ne déclenche
  rien (les soldes suivent à la lecture suivante).
- L'action de scène ajoute une dépense dans la devise du projet, datée du jour ; les autres devises,
  dates et les remboursements se saisissent dans I Hate Money.
- Testée contre un vrai serveur I Hate Money (version 7, sous Docker), pas encore avec Gladys : vos
  retours sont bienvenus sur le forum.
