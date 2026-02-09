const { createClient } = supabase;
const supabaseClient = createClient(
    'https://qoojqtavpuigfonunyws.supabase.co',
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFvb2pxdGF2cHVpZ2ZvbnVueXdzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NDM3Njg3ODIsImV4cCI6MjA1OTM0NDc4Mn0.u4-fkhMzWyX1OE5RAFjH0usereP0Bu3687_uP4VUFE8'
);

const showLoading = (elementId) => {
    document.getElementById(elementId).style.display = 'block';
};

const hideLoading = (elementId) => {
    document.getElementById(elementId).style.display = 'none';
};

const logout = async () => {
    const { error } = await supabaseClient.auth.signOut();
    if (error) {
        console.error('Logout error:', error);
        return;
    }
    window.location.href = 'login.html';
};

const getCurrentUser = async () => {
    const { data: { user }, error } = await supabaseClient.auth.getUser();
    if (error || !user) {
        console.error('User fetch error:', error);
        window.location.href = 'login.html';
        return null;
    }
    return user;
};


// --- MODIFIED: LOGIQUE DE GÉOLOCALISATION AMÉLIORÉE ---
document.addEventListener('DOMContentLoaded', () => {
    // On sélectionne tous les éléments par leur classe
    const locationSwitches = document.querySelectorAll('.location-switch');
    const locationDisplays = document.querySelectorAll('.location-display');

    if (locationSwitches.length === 0) {
        return; // Ne rien faire si les éléments n'existent pas
    }

    // Fonction pour mettre à jour le contenu HTML de tous les affichages
    const updateLocationDisplay = (html) => {
        locationDisplays.forEach(display => {
            // On utilise innerHTML pour permettre l'ajout de liens ou d'icônes
            display.innerHTML = html;
        });
    };

    // Fonction pour synchroniser l'état de tous les interrupteurs
    const setSwitchesState = (isChecked) => {
        locationSwitches.forEach(sw => {
            sw.checked = isChecked;
        });
    };

    // Fonction pour obtenir et afficher une localisation précise
    const getLocation = () => {
        if (!navigator.geolocation) {
            updateLocationDisplay('<span>Non supportée</span>');
            return;
        }

        // Affiche un indicateur de chargement
        updateLocationDisplay('<span>Détection... <i class="fas fa-spinner fa-spin"></i></span>');
        
        const options = {
            enableHighAccuracy: true,
            timeout: 10000, // Timeout de 10 secondes
            maximumAge: 0
        };

        navigator.geolocation.getCurrentPosition(async (position) => {
            const { latitude, longitude } = position.coords;
            
            try {
                const response = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}`);
                if (!response.ok) {
                    throw new Error(`API request failed with status ${response.status}`);
                }
                
                const data = await response.json();
                
                // Construit une adresse plus précise
                const address = data.address;
                const suburb = address.suburb || address.neighbourhood || '';
                const city = address.city || address.town || address.village || '';
                const country = address.country || '';
                
                let preciseLocation = [suburb, city, country].filter(Boolean).join(', ');
                
                if (!preciseLocation) {
                    preciseLocation = "Lieu inconnu";
                }

                updateLocationDisplay(`<span>${preciseLocation}</span>`);
                localStorage.setItem('locationPreference', 'on');
                localStorage.setItem('lastKnownLocation', preciseLocation);

            } catch (error) {
                console.error("Reverse geocoding error:", error);
                // Affiche un lien pour réessayer en cas d'erreur API
                updateLocationDisplay('<em class="location-retry" style="cursor: pointer; text-decoration: underline; color: red;">Réessayez</em>');
            }
        }, (error) => {
            console.error("Geolocation error:", error);
            let errorMessage;
            if (error.code === error.PERMISSION_DENIED) {
                errorMessage = "Permission refusée";
            } else {
                // Pour les autres erreurs (timeout, position non dispo), on propose de réessayer
                errorMessage = '<em class="location-retry" style="cursor: pointer; text-decoration: underline; color: red;">Réessayez</em>';
            }
            updateLocationDisplay(errorMessage);
            setSwitchesState(false);
            localStorage.setItem('locationPreference', 'off');
        }, options);
    };

    // Fonction pour masquer la localisation
    const hideLocation = () => {
        updateLocationDisplay('<span>Masquée</span>');
        localStorage.setItem('locationPreference', 'off');
        localStorage.removeItem('lastKnownLocation');
    };

    // Ajout des écouteurs d'événements sur chaque interrupteur
    locationSwitches.forEach(sw => {
        sw.addEventListener('change', (e) => {
            const isChecked = e.target.checked;
            setSwitchesState(isChecked); // Synchronise les deux interrupteurs
            if (isChecked) {
                getLocation();
            } else {
                hideLocation();
            }
        });
    });

    // Utilise la délégation d'événement sur la navbar pour gérer le clic sur "Réessayez"
    // C'est plus efficace car le lien est ajouté dynamiquement
    document.querySelector('.navbar').addEventListener('click', (e) => {
        if (e.target && e.target.classList.contains('location-retry')) {
            setSwitchesState(true); // S'assure que l'interrupteur est bien activé
            getLocation(); // Relance la détection
        }
    });

    // Au chargement, restaure l'état précédent
    const savedPreference = localStorage.getItem('locationPreference');
    if (savedPreference === 'on') {
        setSwitchesState(true);
        const lastKnownLocation = localStorage.getItem('lastKnownLocation');
        // Affiche la dernière position connue en attendant une actualisation par l'utilisateur
        updateLocationDisplay(lastKnownLocation ? `<span>${lastKnownLocation}</span>` : '<span>Détection...</span>');
    } else {
        setSwitchesState(false);
        updateLocationDisplay('<span>Masquée</span>');
    }
});
