// This script assumes supabaseClient is initialized globally (e.g., in global.js)
document.addEventListener('DOMContentLoaded', () => {
    const contactForm = document.getElementById('contact-form');
    
    // Exit if the form doesn't exist on the current page
    if (!contactForm) {
        return;
    }

    const fullNameInput = document.getElementById('full_name');
    const emailInput = document.getElementById('contact_email');
    const messageInput = document.getElementById('message');
    const submitButton = document.getElementById('contact-submit-btn');
    const feedbackDiv = document.getElementById('contact-feedback');

    /**
     * Displays a feedback message to the user.
     * @param {string} message The message to display.
     * @param {string} type The Bootstrap alert type (e.g., 'success', 'danger').
     */
    const showFeedback = (message, type = 'danger') => {
        feedbackDiv.innerHTML = `<div class="alert alert-${type}" role="alert">${message}</div>`;
        setTimeout(() => {
            feedbackDiv.innerHTML = '';
        }, 5000);
    };

    /**
     * Toggles the submit button's state between loading and normal.
     * @param {boolean} isLoading - True to show loading state, false otherwise.
     */
    const toggleButtonState = (isLoading) => {
        const btnText = submitButton.querySelector('.btn-text');
        const spinner = submitButton.querySelector('.spinner-border');
        if (isLoading) {
            submitButton.disabled = true;
            btnText.textContent = 'Envoi en cours...';
            spinner.classList.remove('d-none');
        } else {
            submitButton.disabled = false;
            btnText.textContent = 'Envoyer le Message';
            spinner.classList.add('d-none');
        }
    };

    // Handle the contact form submission
    contactForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const fullName = fullNameInput.value.trim();
        const email = emailInput.value.trim();
        const message = messageInput.value.trim();

        // Simple validation
        if (!fullName || !email || !message) {
            showFeedback('Veuillez remplir tous les champs.', 'warning');
            return;
        }

        toggleButtonState(true);

        try {
            // Insert the data into the 'contact_messages' table
            const { error } = await supabaseClient
                .from('contact_messages')
                .insert([
                    { full_name: fullName, email: email, message: message }
                ]);

            if (error) {
                // If there's an error, throw it to be caught by the catch block
                throw error;
            }

            // On success
            showFeedback('Votre message a bien été envoyé. Merci !', 'success');
            contactForm.reset(); // Clear the form fields

        } catch (error) {
            console.error('Contact form submission error:', error);
            showFeedback('Une erreur est survenue. Veuillez réessayer plus tard.', 'danger');
        } finally {
            // Always restore the button state
            toggleButtonState(false);
        }
    });
});
