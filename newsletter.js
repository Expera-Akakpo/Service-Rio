// This script assumes supabaseClient is initialized globally (e.g., in global.js)
document.addEventListener('DOMContentLoaded', () => {
    const newsletterForm = document.getElementById('newsletter-form');
    const emailInput = document.getElementById('newsletter-email');
    const submitButton = document.getElementById('newsletter-submit-btn');
    const feedbackDiv = document.getElementById('newsletter-feedback');

    // Exit if the form doesn't exist on the current page
    if (!newsletterForm) {
        return;
    }

    /**
     * Displays a feedback message to the user.
     * @param {string} message The message to display.
     * @param {string} type The Bootstrap alert type (e.g., 'success', 'danger', 'info').
     */
    const showFeedback = (message, type = 'danger') => {
        feedbackDiv.innerHTML = `<div class="alert alert-${type}" role="alert">${message}</div>`;
        // Hide the message after 5 seconds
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
            btnText.textContent = 'Envoi...';
            spinner.classList.remove('d-none');
        } else {
            submitButton.disabled = false;
            btnText.textContent = "S'abonner";
            spinner.classList.add('d-none');
        }
    };

    // Handle the form submission
    newsletterForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = emailInput.value.trim();

        // Basic validation
        if (!email) {
            showFeedback('Veuillez entrer une adresse e-mail valide.', 'warning');
            return;
        }

        toggleButtonState(true);

        try {
            // 1. Check if the email already exists in the 'newsletter_subscriptions' table.
            const { data: existingEmails, error: selectError } = await supabaseClient
                .from('newsletter_subscriptions')
                .select('email')
                .eq('email', email);

            if (selectError) {
                // Don't throw for select errors, just log them and try to insert.
                // The database unique constraint will handle duplicates anyway.
                console.error('Error checking for existing email:', selectError.message);
            }

            if (existingEmails && existingEmails.length > 0) {
                showFeedback('Cette adresse e-mail est déjà abonnée.', 'info');
                emailInput.value = ''; // Clear the input
                toggleButtonState(false);
                return;
            }

            // 2. If it doesn't exist, insert the new email.
            const { error: insertError } = await supabaseClient
                .from('newsletter_subscriptions')
                .insert([{ email: email }]);

            if (insertError) {
                // The unique constraint error code is '23505' for PostgreSQL.
                // This is a failsafe in case the initial check fails.
                if (insertError.code === '23505') {
                     showFeedback('Cette adresse e-mail est déjà abonnée.', 'info');
                } else {
                    // For other errors, throw them to be caught by the catch block.
                    throw insertError;
                }
            } else {
                // On success, show a confirmation message.
                showFeedback('Merci pour votre abonnement !', 'success');
                emailInput.value = ''; // Clear the input
            }

        } catch (error) {
            console.error('Newsletter subscription error:', error);
            showFeedback('Une erreur est survenue. Veuillez réessayer plus tard.', 'danger');
        } finally {
            // Always restore the button state.
            toggleButtonState(false);
        }
    });
});
