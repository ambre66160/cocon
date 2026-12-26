# Cocon

Un tableau de bord personnel qui réunit habitudes et hygiène, calendrier, tâches, objectifs, sport, lecture, journal (humeur, sommeil, eau), mood board et budget. La page d'accueil est une chambre animée : chaque objet ouvre un domaine de vie et s'illumine à mesure que la journée avance.

HTML, CSS et JavaScript, sans étape de build. Une seule bibliothèque, `supabase-js` 2.121.0, copiée dans `js/vendor/`. Un double-clic sur `index.html` suffit pour l'essayer ; l'effet de relief au passage de la souris n'apparaît qu'une fois le site servi par un serveur (GitHub Pages, ou `python3 -m http.server`).

Un mini-moi vit dans la chambre. Quand tu notes un verre d'eau, une séance ou une tâche, il va faire le geste ; le reste du temps il propose ce qui manque le plus, et rappelle de se reposer. Touche-le pour changer son allure. Sous la chambre, six jauges permettent de noter en un clic, avec annulation.

Chaque livre peut recevoir sa propre image de couverture (page Lecture). Elle est réduite puis gardée dans le navigateur, avec le reste des données, et suit la sauvegarde.

Le mood board réunit des images, des phrases et des couleurs. Les images se choisissent à plusieurs, se déposent ou se collent directement sur la page. Elles sont gardées comme les couvertures.

Le calendrier affiche le jour, la semaine ou le mois. Un rendez-vous se déplace en le glissant (appui long au doigt), se rallonge par son bord bas, et chaque déplacement peut s'annuler. S'arrêter sur une flèche en glissant change de période. Les tâches datées y apparaissent aussi, avec un contour : c'est la même tâche que dans À faire, la cocher ou la glisser vers un autre jour la change partout.

Le Pomodoro a ses décors animés (pluie, coin du feu, nuit, mer, neige, ta chambre) ou tes propres photos, et un mélangeur de sons : trois musiques et six ambiances fabriquées par le navigateur, sans fichier, donc disponibles hors connexion. Tu peux aussi écouter tes fichiers audio. Décor, sons et durées restent sur l'appareil ; les sessions terminées suivent tes autres données et le bilan du Journal.

Tout se fait depuis l'accueil. « Que veux-tu faire ? » réunit chaque action possible, puis trois ensembles montrent où tu en es : Ma journée, Mon bien-être, Mes projets. Le menu suit le même classement (`ENSEMBLES` dans `js/views.js`). Chaque page garde le détail et l'historique.

## Compte et synchronisation (Supabase)

Facultatif : sans clé dans `js/config.js`, Cocon garde tout dans le navigateur.

1. Dans Supabase, SQL Editor : colle `supabase/schema.sql` et lance-le. Le script peut être relancé, il n'efface rien (à refaire si ta base date d'avant le calendrier, le mood board, le Pomodoro ou les catégories de budget : il ajoute les tables qui manquent ; d'ici là, leurs données restent sur l'appareil).
2. Authentication, Users, « Add user » : crée ton compte en le confirmant automatiquement.
3. Authentication, réglages de connexion : désactive les nouvelles inscriptions.
4. Copie la clé publique (« publishable » ou « anon ») dans `js/config.js`. Jamais la clé « secret » ou « service_role ».

Les règles d'accès (RLS) réservent chaque ligne et chaque image à son compte. Exemple de requête, les pages lues par mois :

```sql
select date_trunc('month', date)::date as mois, sum(pages) as pages
from lectures group by 1 order by 1;
```

## Mettre en ligne avec GitHub Pages

1. Crée un dépôt sur GitHub et envoie ces fichiers sur la branche `main`.
2. Dans le dépôt : Settings, Pages, Source « Deploy from a branch », branche `main`, dossier `/ (root)`.
3. L'adresse s'affiche au bout d'une minute environ. Sur téléphone, « Ajouter à l'écran d'accueil » l'installe comme une application, utilisable hors connexion.

## Où sont mes données ?

Toujours sur l'appareil (`localStorage`, et IndexedDB pour les images), jamais dans le dépôt. Avec un compte, elles sont aussi dans ta base Supabase et se synchronisent entre appareils. Sans compte, vider les données du navigateur les efface : Réglages permet de télécharger une sauvegarde.

## Où modifier quoi

| Fichier | Contenu |
|---|---|
| `css/tokens.css` | couleurs, tailles, thème nuit, saisons |
| `css/app.css`, `css/scenes.css`, `css/piece.css` | mise en page, objets illustrés, chambre |
| `js/store.js` | données, calculs, habitudes proposées au départ |
| `js/piece.js` | la chambre : objets cliquables, relief, lumière selon l'heure |
| `media/` | la chambre photographiée le jour, le soir et la nuit, sa carte de profondeur, et photos des objets (lune, verre, livres, plante, bois) (`sources/` : originaux générés) |
| `media/sources/chambre.py` | modélise la chambre dans Blender, en mètres, et produit ses images, `js/chambre-plan.js` et `chambre.blend` : `blender -b --python media/sources/chambre.py -- .` (une vingtaine de minutes) |
| `js/chambre-plan.js` | la caméra de la chambre, la place des objets et ce qui peut cacher le mini-moi : c'est ce qui les garde à la même échelle |
| `media/sources/mini-moi.py` | fabrique le mini-moi dans Blender (5.2, avec l'extension MPFB) à partir de ressources MakeHuman, puis produit `js/mini-modele.js` et `mini-moi.blend` : `blender -b --python media/sources/mini-moi.py -- . <dossier des ressources>` (les paquets à télécharger sont listés en tête du script) |
| `js/mini.js`, `css/mini.css` | le mini-moi : squelette et lumière, gestes, déplacements, choix de son allure |
| `js/jauges.js` | les jauges sous la chambre, les gestes notés en un clic, ce que dit le mini-moi |
| `js/scenes.js` | verre d'eau, sommeil, étagère, régularité, respiration |
| `js/pomodoro.js`, `css/pomodoro.css` | le minuteur, les panneaux Décor et Sons |
| `js/decors.js` | les fonds animés du Pomodoro |
| `js/sons.js` | les musiques et ambiances du Pomodoro |
| `js/calendrier.js`, `css/calendrier.css` | le calendrier : trois vues, glisser-déposer, couleurs |
| `js/views.js` | une fonction par page |
| `js/main.js` | navigation, formulaires, actions |
| `js/images.js` | couvertures de livres et images du mood board, gardées sur l'appareil |
| `js/synchro.js` | connexion et synchronisation avec Supabase |
| `js/config.js` | adresse et clé publique du projet Supabase |
| `supabase/schema.sql` | tables, règles d'accès et stockage des images |
