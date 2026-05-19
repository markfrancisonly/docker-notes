// Convert and HTML special char to the UTF-8
function convertHTMLEntity(text){
    const span = document.createElement('span');

    return text
    .replace(/&[#A-Za-z0-9]+;/gi, (entity,position,text)=> {
        span.innerHTML = entity;
        return span.innerText;
    });
}

function selectAndCut() {

    navigator.clipboard.writeText(getNoteText()).then(() => {
        setNoteText('');
        save();
      }, () => {
        /* clipboard write failed */
      });
}

function escapeHTML(text) {
    return text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function splitTrailingUrlPunctuation(url) {
    let trailing = '';

    while (url.length > 0) {
        const lastChar = url[url.length - 1];

        if (/[.,!?;:]/.test(lastChar) ||
            (lastChar === ')' && (url.match(/\(/g) || []).length < (url.match(/\)/g) || []).length)) {
            trailing = lastChar + trailing;
            url = url.slice(0, -1);
        } else {
            break;
        }
    }

    return { url: url, trailing: trailing };
}

function linkifyText(text) {
    const urlPattern = /((?:https?:\/\/|www\.)[^\s<>"']+)/gi;
    let output = '';
    let lastIndex = 0;

    text.replace(urlPattern, function(match, url, offset) {
        const parts = splitTrailingUrlPunctuation(match);

        output += escapeHTML(text.slice(lastIndex, offset));
        lastIndex = offset + match.length;

        if (parts.url === '') {
            output += escapeHTML(parts.trailing);
            return match;
        }

        const href = /^https?:\/\//i.test(parts.url) ? parts.url : 'https://' + parts.url;

        output += '<a href="' + escapeHTML(href) + '" target="_blank" rel="noopener noreferrer">' +
            escapeHTML(parts.url) +
            '</a>' +
            escapeHTML(parts.trailing);

        return match;
    });

    return output + escapeHTML(text.slice(lastIndex));
}

function getNoteText() {
    const noteField = document.getElementById("noteField");

    return noteField.innerText.replace(/\u00a0/g, ' ');
}

function getCaretPosition(element) {
    const selection = window.getSelection();

    if (!selection.rangeCount) return null;

    const range = selection.getRangeAt(0);

    if (!element.contains(range.endContainer)) return null;

    const preCaretRange = range.cloneRange();
    preCaretRange.selectNodeContents(element);
    preCaretRange.setEnd(range.endContainer, range.endOffset);

    return preCaretRange.toString().length;
}

function restoreCaretPosition(element, position) {
    const range = document.createRange();
    const selection = window.getSelection();
    let currentPosition = 0;
    let restored = false;

    function visit(node) {
        if (restored) return;

        if (node.nodeType === Node.TEXT_NODE) {
            const nextPosition = currentPosition + node.textContent.length;

            if (position <= nextPosition) {
                range.setStart(node, position - currentPosition);
                range.collapse(true);
                restored = true;
            }

            currentPosition = nextPosition;
            return;
        }

        for (let i = 0; i < node.childNodes.length; i++) {
            visit(node.childNodes[i]);
        }
    }

    visit(element);

    if (!restored) {
        range.selectNodeContents(element);
        range.collapse(false);
    }

    selection.removeAllRanges();
    selection.addRange(range);
}

function setNoteText(text, caretPosition) {
    const noteField = document.getElementById("noteField");

    noteField.innerHTML = linkifyText(text);

    if (caretPosition !== undefined && caretPosition !== null && document.activeElement === noteField) {
        restoreCaretPosition(noteField, caretPosition);
    }
}

function save() {

    $.post( "/api/"+path , { note: getNoteText() } )
    .done(function(data) {
        // saved
        //console.log(data);
        lastSave = 0;
        // if($("#loader").is(":visible")){
        //     $("#loader").transition('zoom');
        // }
    })
    .fail(function() {
        // fail
    });
}

// Reload note
function reloadNote (lastSave) {
    
    $.getJSON( "/api/"+path, function( data ) {
        // Ignore load if last save < 2
        if (lastSave < 2) return;

        //$("#loader").hide();
        $("#errorMessage").hide();
        
        $("#noteField").attr("contenteditable", "true");

        if (data['content'] != getNoteText())
        {
            setNoteText(data['content']);
            resizeToContent();
        }

        if(data['updateAtHumanize'] === '') {
            $("#updateAtHumanize").parent(".ribbon").hide();
        } else {
            $("#updateAtHumanize").parent(".ribbon").show();
            $("#updateAtHumanize").html(data['updateAtHumanize']);
        }
    })
        .fail(function() {
            $("#errorMessage").show();
            $("#errorMessage").html("Connection lost!");
        });
}

function resizeToContent()
{
    // Resize to note content
    $('#noteField').height(0);
    $('#noteContainer').height(0);
    let preferredHeight = document.getElementById("noteField").scrollHeight + 25;
    $('#noteContainer').height(Math.max(295, preferredHeight));
}


// When document is ready
(function(){
    console.log("PATH:", "/"+path);

    // Show server errors
    if (error != '') {
        console.log("INTERNAL ERROR:", convertHTMLEntity(error));
    }
    
    // During the first load
    let lastSave = 2;
    reloadNote(lastSave);

    // Load note every 2 seconds
    setInterval(function(){
        lastSave = lastSave+1

        // Reload note
        if (lastSave > 1 ) {
            reloadNote(lastSave);
        }

        // If some fail, force hide the loader
        // if (lastSave > 2 ) {
        //     $("#loader").hide();
        // }
    }, 2000);

    $('#noteField').on('paste', function(event) {
        event.preventDefault();

        const clipboardData = event.originalEvent.clipboardData || window.clipboardData;
        const text = clipboardData.getData('text/plain');

        document.execCommand('insertText', false, text);
    });

    $('#noteField').on('change keyup paste input propertychange', function() {
        // console.log(lastSave);
        //resizeToContent();
        lastSave = 0;
    });

    // Save content update
    let lastKeyPress;
    $('#noteField').on('change keyup paste input propertychange', function() {
        // $("#loader").transition('show').transition('stop all');
        const caretPosition = getCaretPosition(document.getElementById("noteField"));
        const noteText = getNoteText();
        setNoteText(noteText, caretPosition);
        
        resizeToContent();

        clearTimeout(lastKeyPress);
        lastKeyPress = setTimeout(function() {
            save();
        }, 500);
    });

    $('#noteField').on('click', 'a', function(event) {
        event.preventDefault();
        window.open(this.href, '_blank', 'noopener');
    });
})();
