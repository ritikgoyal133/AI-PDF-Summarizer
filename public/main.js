/**
 * Main JavaScript File
 * Handles PDF upload, AJAX requests, and UI interactions
 */

$(document).ready(function() {
    // Store session ID for Q&A
    let currentSessionId = null;

    // Update file input label when file is selected
    $('#pdfFile').on('change', function() {
        const fileName = $(this)[0].files[0]?.name || 'Choose file...';
        $(this).next('.custom-file-label').html(fileName);
    });

    // Handle form submission
    $('#uploadForm').on('submit', async function(e) {
        e.preventDefault();

        const fileInput = $('#pdfFile')[0];
        const file = fileInput.files[0];

        // Validate file selection
        if (!file) {
            Swal.fire({
                icon: 'error',
                title: 'No File Selected',
                text: 'Please select a PDF file to upload.',
                confirmButtonColor: '#4facfe'
            });
            return;
        }

        // Validate file type
        if (file.type !== 'application/pdf') {
            Swal.fire({
                icon: 'error',
                title: 'Invalid File Type',
                text: 'Please upload a PDF file only.',
                confirmButtonColor: '#4facfe'
            });
            return;
        }

        // Validate file size (5MB)
        if (file.size > 5 * 1024 * 1024) {
            Swal.fire({
                icon: 'error',
                title: 'File Too Large',
                text: 'File size must be less than 5MB.',
                confirmButtonColor: '#4facfe'
            });
            return;
        }

        // Show loader and hide summary/QA
        $('#loader').show();
        $('#summaryCard').hide();
        $('#qaCard').hide();
        $('#qaResults').hide();
        $('#submitBtn').prop('disabled', true);

        // Create FormData
        const formData = new FormData();
        formData.append('pdf', file);

        try {
            // Send AJAX request
            const response = await $.ajax({
                url: '/api/summarize',
                type: 'POST',
                data: formData,
                processData: false,
                contentType: false,
                timeout: 300000 // 5 minutes timeout
            });

            // Hide loader
            $('#loader').hide();

            if (response.success && response.answer) {
                // Store session ID for Q&A
                currentSessionId = response.sessionId;
                
                // Display summary (using answer field from structured response)
                $('#summaryContent').html(response.answer.replace(/\n/g, '<br>'));
                $('#summaryCard').show();
                
                // Show Q&A card
                $('#qaCard').show();
                
                // Scroll to summary
                $('html, body').animate({
                    scrollTop: $('#summaryCard').offset().top - 20
                }, 500);

                // Show success notification
                Swal.fire({
                    icon: 'success',
                    title: 'Summary Generated!',
                    text: 'Your PDF has been successfully summarized. You can now ask questions!',
                    timer: 2000,
                    showConfirmButton: false,
                    confirmButtonColor: '#4facfe'
                });
            } else {
                throw new Error('Invalid response from server');
            }

        } catch (error) {
            // Hide loader
            $('#loader').hide();

            // Show error notification
            let errorMessage = 'An error occurred while processing your PDF. Please try again.';
            
            if (error.responseJSON && error.responseJSON.error) {
                errorMessage = error.responseJSON.error;
            } else if (error.statusText) {
                errorMessage = `Error: ${error.statusText}`;
            }

            // Check if it's a quota/billing error for special styling
            const isQuotaError = errorMessage.toLowerCase().includes('quota') || errorMessage.toLowerCase().includes('billing');
            
            Swal.fire({
                icon: 'error',
                title: isQuotaError ? 'API Quota Exceeded' : 'Processing Failed',
                html: `<div style="text-align: left; max-width: 500px; margin: 0 auto;">${errorMessage.replace(/\n/g, '<br>')}</div>`,
                confirmButtonColor: '#4facfe',
                width: '600px'
            });
        } finally {
            // Re-enable submit button
            $('#submitBtn').prop('disabled', false);
        }
    });

    // Copy to clipboard functionality
    $('#copyBtn').on('click', function() {
        const summaryText = $('#summaryContent').text();
        
        // Create temporary textarea
        const tempTextarea = $('<textarea>');
        $('body').append(tempTextarea);
        tempTextarea.val(summaryText).select();
        
        try {
            document.execCommand('copy');
            tempTextarea.remove();
            
            // Show success notification
            Swal.fire({
                icon: 'success',
                title: 'Copied!',
                text: 'Summary copied to clipboard.',
                timer: 1500,
                showConfirmButton: false,
                confirmButtonColor: '#4facfe'
            });
        } catch (err) {
            tempTextarea.remove();
            Swal.fire({
                icon: 'error',
                title: 'Copy Failed',
                text: 'Could not copy to clipboard. Please select and copy manually.',
                confirmButtonColor: '#4facfe'
            });
        }
    });

    // Download as TXT functionality
    $('#downloadBtn').on('click', function() {
        const summaryText = $('#summaryContent').text();
        const filename = 'pdf-summary-' + new Date().toISOString().slice(0, 10) + '.txt';
        
        // Create blob and download
        const blob = new Blob([summaryText], { type: 'text/plain' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);

        // Show success notification
        Swal.fire({
            icon: 'success',
            title: 'Downloaded!',
            text: 'Summary saved as text file.',
            timer: 1500,
            showConfirmButton: false,
            confirmButtonColor: '#667eea'
        });
    });

    // Handle Q&A form submission
    $('#qaForm').on('submit', async function(e) {
        e.preventDefault();

        if (!currentSessionId) {
            Swal.fire({
                icon: 'error',
                title: 'No PDF Loaded',
                text: 'Please upload a PDF first before asking questions.',
                confirmButtonColor: '#4facfe'
            });
            return;
        }

        const question = $('#questionInput').val().trim();
        const language = $('#languageSelect').val();

        if (!question) {
            Swal.fire({
                icon: 'error',
                title: 'Question Required',
                text: 'Please enter a question.',
                confirmButtonColor: '#4facfe'
            });
            return;
        }

        // Show loader and hide previous results
        $('#qaLoader').show();
        $('#qaResults').hide();
        $('#askBtn').prop('disabled', true);

        try {
            const response = await $.ajax({
                url: '/api/ask',
                type: 'POST',
                contentType: 'application/json',
                data: JSON.stringify({
                    sessionId: currentSessionId,
                    question: question,
                    language: language || null
                }),
                timeout: 120000 // 2 minutes timeout
            });

            // Hide loader
            $('#qaLoader').hide();

            if (response.success && response.answer) {
                // Display answer
                $('#qaAnswer').html(response.answer.replace(/\n/g, '<br>'));
                $('#qaSource').text(response.source || 'PDF document');
                $('#qaResults').show();

                // Scroll to results
                $('html, body').animate({
                    scrollTop: $('#qaResults').offset().top - 20
                }, 500);
            } else {
                throw new Error('Invalid response from server');
            }

        } catch (error) {
            // Hide loader
            $('#qaLoader').hide();

            // Show error notification
            let errorMessage = 'An error occurred while processing your question. Please try again.';
            
            if (error.responseJSON && error.responseJSON.error) {
                errorMessage = error.responseJSON.error;
            } else if (error.statusText) {
                errorMessage = `Error: ${error.statusText}`;
            }

            Swal.fire({
                icon: 'error',
                title: 'Question Failed',
                text: errorMessage,
                confirmButtonColor: '#4facfe'
            });
        } finally {
            // Re-enable ask button
            $('#askBtn').prop('disabled', false);
        }
    });

    // Copy Q&A answer to clipboard
    $('#copyQaBtn').on('click', function() {
        const answerText = $('#qaAnswer').text();
        
        // Create temporary textarea
        const tempTextarea = $('<textarea>');
        $('body').append(tempTextarea);
        tempTextarea.val(answerText).select();
        
        try {
            document.execCommand('copy');
            tempTextarea.remove();
            
            // Show success notification
            Swal.fire({
                icon: 'success',
                title: 'Copied!',
                text: 'Answer copied to clipboard.',
                timer: 1500,
                showConfirmButton: false,
                confirmButtonColor: '#4facfe'
            });
        } catch (err) {
            tempTextarea.remove();
            Swal.fire({
                icon: 'error',
                title: 'Copy Failed',
                text: 'Could not copy to clipboard. Please select and copy manually.',
                confirmButtonColor: '#4facfe'
            });
        }
    });
});

