
/**
 * Клиентска логика на FoodAnalyzerAI с jQuery и Bootstrap 5.
 * Поддържа синхронен анализ, асинхронен анализ, паралелно
 * сравнение на два Gemini модела и визуализация на макронутриентите.
 */

$(function () {
    let latestJsonData = null;
    let selectedSampleBlob = null;

    // --------------------------------------------------
    // Съобщения за грешки
    // --------------------------------------------------

    function showError(message) {
        $("#alertMessage").text(message);
        $("#alertContainer").removeClass("d-none");
    }

    function hideError() {
        $("#alertContainer").addClass("d-none");
    }

    $("#closeAlertBtn").on("click", function () {
        hideError();
    });

    // --------------------------------------------------
    // Форматиране на JSON
    // --------------------------------------------------

    function syntaxHighlightJson(jsonObj) {
        const pretty = JSON.stringify(jsonObj, null, 2)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;");

        return pretty.replace(
            /("(\\u[a-zA-Z0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+\-]?\d+)?)/g,
            function (match) {
                let cls = "json-number";

                if (/^"/.test(match)) {
                    cls = /:$/.test(match) ? "json-key" : "json-string";
                } else if (/true|false|null/.test(match)) {
                    cls = "json-boolean";
                }

                return '<span class="' + cls + '">' + match + "</span>";
            }
        );
    }

    // --------------------------------------------------
    // Преглед на снимката
    // --------------------------------------------------

    function showImagePreview(fileOrBlob, fileName) {
        const reader = new FileReader();

        reader.onload = function (e) {
            $("#imagePreview").attr("src", e.target.result);
            $("#previewWrapper").removeClass("d-none");

            const sizeKb = (fileOrBlob.size / 1024).toFixed(1);

            $("#fileInfoBadge")
                .text(fileName + " (" + sizeKb + " KB)")
                .removeClass("d-none");
        };

        reader.readAsDataURL(fileOrBlob);
    }

    // Избор на снимка
    $("#imageInput").on("change", function () {
        hideError();
        selectedSampleBlob = null;

        const files = this.files;

        if (files && files.length > 0) {
            showImagePreview(files[0], files[0].name);
        }
    });

    // Drag & Drop
    const $dropZone = $("#dropZone");

    $dropZone.on("dragover dragenter", function (e) {
        e.preventDefault();
        e.stopPropagation();
        $dropZone.addClass("dragover");
    });

    $dropZone.on("dragleave drop", function (e) {
        e.preventDefault();
        e.stopPropagation();
        $dropZone.removeClass("dragover");
    });

    $dropZone.on("drop", function (e) {
        const dt = e.originalEvent.dataTransfer;

        if (dt && dt.files && dt.files.length > 0) {
            $("#imageInput")[0].files = dt.files;
            $("#imageInput").trigger("change");
        }
    });

    // Зареждане на примерна снимка
    $("#loadSampleBtn").on("click", function () {
        hideError();

        fetch("/static/img/sample_meal.png")
            .then(function (res) {
                if (!res.ok) {
                    throw new Error(
                        "Неуспешно зареждане на примерната снимка."
                    );
                }

                return res.blob();
            })
            .then(function (blob) {
                selectedSampleBlob = blob;
                $("#imageInput").val("");
                showImagePreview(blob, "sample_meal.png");
            })
            .catch(function (err) {
                showError(err.message);
            });
    });

    // --------------------------------------------------
    // FormData
    // --------------------------------------------------

    function createImageFormData() {
        const fileInput = $("#imageInput")[0];
        const hasUploadedFile =
            fileInput.files && fileInput.files.length > 0;

        if (!hasUploadedFile && !selectedSampleBlob) {
            showError(
                "Моля, изберете снимка или натиснете „Зареди примерна снимка“."
            );
            return null;
        }

        const formData = new FormData();

        if (hasUploadedFile) {
            formData.append("image", fileInput.files[0]);
        } else {
            formData.append(
                "image",
                selectedSampleBlob,
                "sample_meal.png"
            );
        }

        return formData;
    }

    // --------------------------------------------------
    // Разпределение на калориите по макронутриенти
    // --------------------------------------------------

    function createMacroCalorieDistribution(totals) {
        totals = totals || {};

        // Калории от всеки макронутриент
        const proteins = Number(totals.proteins_g || 0) * 4;
        const fats = Number(totals.fats_g || 0) * 9;
        const carbs = Number(totals.carbs_g || 0) * 4;

        const totalMacroCalories = proteins + fats + carbs;

        // Процентно разпределение
        const proteinPercent = totalMacroCalories > 0
            ? proteins / totalMacroCalories * 100
            : 0;

        const fatPercent = totalMacroCalories > 0
            ? fats / totalMacroCalories * 100
            : 0;

        const carbsPercent = totalMacroCalories > 0
            ? carbs / totalMacroCalories * 100
            : 0;

        const format = value => value.toFixed(1);

        return `
            <div class="progress-stacked mb-3" style="height: 25px;">

                <div class="progress"
                     role="progressbar"
                     aria-label="Белтъчини"
                     aria-valuenow="${format(proteinPercent)}"
                     aria-valuemin="0"
                     aria-valuemax="100"
                     style="width: ${proteinPercent}%">

                    <div class="progress-bar bg-primary"></div>
                </div>

                <div class="progress"
                     role="progressbar"
                     aria-label="Мазнини"
                     aria-valuenow="${format(fatPercent)}"
                     aria-valuemin="0"
                     aria-valuemax="100"
                     style="width: ${fatPercent}%">

                    <div class="progress-bar bg-warning"></div>
                </div>

                <div class="progress"
                     role="progressbar"
                     aria-label="Въглехидрати"
                     aria-valuenow="${format(carbsPercent)}"
                     aria-valuemin="0"
                     aria-valuemax="100"
                     style="width: ${carbsPercent}%">

                    <div class="progress-bar bg-success"></div>
                </div>

            </div>

            <div class="d-flex flex-wrap justify-content-between gap-2 small">

                <span>
                    <span class="badge bg-primary">&nbsp;</span>
                    Белтъчини:
                    <strong>${format(proteinPercent)}%</strong>
                </span>

                <span>
                    <span class="badge bg-warning">&nbsp;</span>
                    Мазнини:
                    <strong>${format(fatPercent)}%</strong>
                </span>

                <span>
                    <span class="badge bg-success">&nbsp;</span>
                    Въглехидрати:
                    <strong>${format(carbsPercent)}%</strong>
                </span>

            </div>
        `;
    }

    // --------------------------------------------------
    // Рендериране на обикновен анализ
    // --------------------------------------------------

    function renderAnalysisResult(data) {
        latestJsonData = data;

        $("#jsonOutput").html(syntaxHighlightJson(data));
        $("#copyJsonBtn, #downloadJsonBtn").prop("disabled", false);

        $("#dishTitle").text(
            data.dish_name || "Анализирани хранителни продукти"
        );

        $("#metaModeBadge")
            .text(
                (data.model_used || "gemini") +
                " · " +
                (data.execution_mode || "sync")
            )
            .removeClass("d-none");

        const totals = data.totals || {};

        $("#totalGrams, #footGrams").text(
            Number(totals.estimated_grams || 0).toFixed(1)
        );

        $("#totalProteins, #footProteins").text(
            Number(totals.proteins_g || 0).toFixed(1)
        );

        $("#totalFats, #footFats").text(
            Number(totals.fats_g || 0).toFixed(1)
        );

        $("#totalCarbs, #footCarbs").text(
            Number(totals.carbs_g || 0).toFixed(1)
        );

        $("#totalKcal").text(
            Number(totals.estimated_kcal || 0).toFixed(0)
        );

        // Нова прогресивна лента за макронутриентите
        $("#macroCalorieDistribution").html(
            createMacroCalorieDistribution(totals)
        );

        // Таблица със съставките
        const $tbody = $("#ingredientsTableBody").empty();

        const ingredients = Array.isArray(data.ingredients)
            ? data.ingredients
            : [];

        if (ingredients.length === 0) {
            $tbody.append(
                '<tr><td colspan="5" class="text-center text-muted py-3">' +
                "Не са открити хранителни съставки на изображението." +
                "</td></tr>"
            );
        } else {
            $.each(ingredients, function (_idx, item) {
                const $row = $("<tr>");
                const $nameCell = $("<td>");

                $nameCell.append(
                    $("<div>")
                        .addClass("fw-semibold")
                        .text(item.name || "Неизвестна съставка")
                );

                const allergens = Array.isArray(item.allergens)
                    ? item.allergens
                    : [];

                if (allergens.length > 0) {
                    const $badges = $("<div>")
                        .addClass("mt-1 d-flex flex-wrap gap-1");

                    $.each(allergens, function (_index, allergen) {
                        $badges.append(
                            $("<span>")
                                .addClass(
                                    "badge rounded-pill text-bg-warning"
                                )
                                .text(allergen)
                        );
                    });

                    $nameCell.append($badges);
                } else {
                    $nameCell.append(
                        $("<small>")
                            .addClass("text-muted d-block mt-1")
                            .text("Няма установени алергени")
                    );
                }

                $row.append($nameCell);

                $row.append(
                    $("<td>")
                        .addClass("text-end")
                        .text(
                            Number(item.estimated_grams || 0).toFixed(1)
                        )
                );

                $row.append(
                    $("<td>")
                        .addClass("text-end text-primary")
                        .text(Number(item.proteins_g || 0).toFixed(1))
                );

                $row.append(
                    $("<td>")
                        .addClass("text-end text-warning-emphasis")
                        .text(Number(item.fats_g || 0).toFixed(1))
                );

                $row.append(
                    $("<td>")
                        .addClass("text-end text-success")
                        .text(Number(item.carbs_g || 0).toFixed(1))
                );

                $tbody.append($row);
            });
        }

        $("#analysisNotes").text(data.notes || "");

        $("#emptySummaryState").addClass("d-none");
        $("#nutritionSummaryContent").removeClass("d-none");
    }

    // --------------------------------------------------
    // Обикновен синхронен / асинхронен анализ
    // --------------------------------------------------

    $("#analyzeForm").on("submit", function (e) {
        e.preventDefault();
        hideError();

        const formData = createImageFormData();

        if (!formData) {
            return;
        }

        formData.append("model", $("#modelSelect").val());

        const mode = $("input[name='executionMode']:checked").val();

        const endpoint = mode === "async"
            ? "/api/analyze-async"
            : "/api/analyze";

        $("#submitBtn").prop("disabled", true);
        $("#submitBtnText").addClass("d-none");
        $("#submitSpinner").removeClass("d-none");

        $.ajax({
            url: endpoint,
            type: "POST",
            data: formData,
            processData: false,
            contentType: false,
            dataType: "json",

            success: function (responseJson) {
                $("#comparisonResults").addClass("d-none");
                renderAnalysisResult(responseJson);
            },

            error: function (jqXHR) {
                let errMsg =
                    "Възникна грешка при анализа на изображението.";

                if (jqXHR.responseJSON && jqXHR.responseJSON.error) {
                    errMsg = jqXHR.responseJSON.error;
                }

                showError(errMsg);
            },

            complete: function () {
                $("#submitBtn").prop("disabled", false);
                $("#submitSpinner").addClass("d-none");
                $("#submitBtnText").removeClass("d-none");
            }
        });
    });

    // --------------------------------------------------
    // Карта за резултат от отделен Gemini модел
    // --------------------------------------------------

    function createModelCard(modelName, modelData) {
        const result = modelData.result || {};
        const totals = result.totals || {};

        const ingredients = Array.isArray(result.ingredients)
            ? result.ingredients
            : [];

        const executionTime = Number(
            modelData.execution_time_seconds || 0
        ).toFixed(3);

        const $card = $("<div>")
            .addClass("card border-0 shadow-sm h-100");

        const $header = $("<div>")
            .addClass("card-header bg-dark text-white py-3");

        $header.append(
            $("<h3>")
                .addClass("h6 fw-bold mb-2")
                .text(modelName)
        );

        // Време за анализ
        const $timeBox = $("<div>")
            .addClass(
                "d-flex align-items-center justify-content-between " +
                "bg-success bg-opacity-10 border border-success rounded-3 p-3"
            );

        const $timeLabel = $("<div>")
            .addClass("small text-white")
            .html(
                '<i class="bi bi-stopwatch me-2"></i>Време за анализ'
            );

        const $timeValue = $("<div>")
            .addClass("fw-bold text-success fs-5")
            .text(executionTime + " сек.");

        $timeBox.append($timeLabel, $timeValue);
        $header.append($timeBox);

        // Информация за кеша
        const $cacheLabel = $("<div>")
            .addClass("mt-2 small");

        if (modelData.cached) {
            $cacheLabel
                .addClass("text-info")
                .html(
                    '<i class="bi bi-database-check me-1"></i>' +
                    "Резултат от кеша"
                );
        } else {
            $cacheLabel
                .addClass("text-white-50")
                .html(
                    '<i class="bi bi-cloud-arrow-up me-1"></i>' +
                    "Нова заявка към Gemini"
                );
        }

        $header.append($cacheLabel);

        const $body = $("<div>").addClass("card-body");

        // Калории
        const $kcal = $("<div>").addClass(
            "p-3 rounded-3 bg-primary-subtle text-center mb-3"
        );

        $kcal.append(
            $("<div>")
                .addClass("small text-primary-emphasis")
                .text("Общо калории")
        );

        $kcal.append(
            $("<div>")
                .addClass("fs-3 fw-bold text-primary-emphasis")
                .text(
                    Number(totals.estimated_kcal || 0).toFixed(0) +
                    " kcal"
                )
        );

        $body.append($kcal);

        // Макронутриенти
        const $macros = $("<div>").addClass("row g-2 mb-3");

        const macroItems = [
            {
                label: "Белтъци",
                value: totals.proteins_g,
                color: "text-primary"
            },
            {
                label: "Мазнини",
                value: totals.fats_g,
                color: "text-warning-emphasis"
            },
            {
                label: "Въглехидрати",
                value: totals.carbs_g,
                color: "text-success"
            }
        ];

        $.each(macroItems, function (_index, macro) {
            const $column = $("<div>").addClass("col-4");

            const $box = $("<div>")
                .addClass("bg-light rounded-3 p-2 text-center h-100");

            $box.append(
                $("<div>")
                    .addClass("small text-secondary")
                    .text(macro.label)
            );

            $box.append(
                $("<div>")
                    .addClass("fw-bold " + macro.color)
                    .text(Number(macro.value || 0).toFixed(1) + " g")
            );

            $column.append($box);
            $macros.append($column);
        });

        $body.append($macros);

        // Разпределение на калориите за конкретния модел
        $body.append(
            $("<h4>")
                .addClass("small fw-bold text-secondary mt-3 mb-2")
                .text("Разпределение на калориите")
        );

        $body.append(
            $(createMacroCalorieDistribution(totals))
        );

        // Съставки
        $body.append(
            $("<h4>")
                .addClass(
                    "small fw-bold text-secondary text-uppercase mt-4"
                )
                .text("Разпознати съставки")
        );

        const $list = $("<ul>")
            .addClass("list-group list-group-flush");

        if (ingredients.length === 0) {
            $list.append(
                $("<li>")
                    .addClass("list-group-item text-muted small")
                    .text("Няма разпознати съставки.")
            );
        } else {
            $.each(ingredients, function (_index, item) {
                const $item = $("<li>")
                    .addClass("list-group-item px-0");

                $item.append(
                    $("<div>")
                        .addClass("fw-semibold")
                        .text(item.name || "Неизвестна съставка")
                );

                $item.append(
                    $("<small>")
                        .addClass("text-muted")
                        .text(
                            Number(item.estimated_grams || 0).toFixed(1) +
                            " g"
                        )
                );

                const allergens = Array.isArray(item.allergens)
                    ? item.allergens
                    : [];

                if (allergens.length > 0) {
                    const $badges = $("<div>")
                        .addClass("d-flex flex-wrap gap-1 mt-1");

                    $.each(allergens, function (_i, allergen) {
                        $badges.append(
                            $("<span>")
                                .addClass("badge text-bg-warning")
                                .text(allergen)
                        );
                    });

                    $item.append($badges);
                }

                $list.append($item);
            });
        }

        $body.append($list);

        $card.append($header, $body);

        return $card;
    }

    // --------------------------------------------------
    // Показване на резултатите от паралелното сравнение
    // --------------------------------------------------

    function renderComparisonResult(data) {
        latestJsonData = data;

        // JSON резултат
        $("#jsonOutput").html(syntaxHighlightJson(data));
        $("#copyJsonBtn, #downloadJsonBtn").prop("disabled", false);

        const models = data.models || {};
        const modelNames = Object.keys(models);

        $("#comparisonModelCards").empty();

        $.each(modelNames, function (_index, modelName) {
            const $column = $("<div>")
                .addClass("col-lg-6");

            $column.append(
                createModelCard(modelName, models[modelName])
            );

            $("#comparisonModelCards").append($column);
        });

        // Средни калории
        $("#comparisonAverageKcal").text(
            Number(data.average_estimated_kcal || 0).toFixed(1)
        );

        // Общо време
        $("#comparisonTotalTime").text(
            Number(data.total_execution_time_seconds || 0).toFixed(2)
        );

        $("#comparisonResults").removeClass("d-none");

        // Скриваме старото обобщение
        $("#nutritionSummaryContent").addClass("d-none");
        $("#emptySummaryState").addClass("d-none");

        $("#metaModeBadge")
            .text(
                "Паралелно сравнение на " +
                modelNames.length +
                " Gemini модела"
            )
            .removeClass("d-none");
    }

    // --------------------------------------------------
    // Бутон за сравнение на двата модела
    // --------------------------------------------------

    $("#compareModelsBtn").on("click", function () {
        hideError();

        const formData = createImageFormData();

        if (!formData) {
            return;
        }

        $("#compareModelsBtn").prop("disabled", true);
        $("#compareModelsBtnText").addClass("d-none");
        $("#compareModelsSpinner").removeClass("d-none");

        $.ajax({
            url: "/api/compare-models",
            type: "POST",
            data: formData,
            processData: false,
            contentType: false,
            dataType: "json",

            success: function (responseJson) {
                renderComparisonResult(responseJson);
            },

            error: function (jqXHR) {
                let errMsg =
                    "Възникна грешка при сравнението на моделите.";

                if (jqXHR.responseJSON && jqXHR.responseJSON.error) {
                    errMsg = jqXHR.responseJSON.error;
                }

                showError(errMsg);
            },

            complete: function () {
                $("#compareModelsBtn").prop("disabled", false);
                $("#compareModelsSpinner").addClass("d-none");
                $("#compareModelsBtnText").removeClass("d-none");
            }
        });
    });

    // --------------------------------------------------
    // Копиране на JSON
    // --------------------------------------------------

    $("#copyJsonBtn").on("click", function () {
        if (!latestJsonData) {
            return;
        }

        const raw = JSON.stringify(latestJsonData, null, 2);

        navigator.clipboard.writeText(raw).then(function () {
            const $btn = $("#copyJsonBtn");
            const originalHtml = $btn.html();

            $btn.html(
                '<i class="bi bi-check2 me-1"></i>Копирано!'
            );

            setTimeout(function () {
                $btn.html(originalHtml);
            }, 1800);
        }).catch(function () {
            showError("Неуспешно копиране на JSON обекта.");
        });
    });

    // --------------------------------------------------
    // Изтегляне на JSON файл
    // --------------------------------------------------

    $("#downloadJsonBtn").on("click", function () {
        if (!latestJsonData) {
            return;
        }

        const blob = new Blob(
            [JSON.stringify(latestJsonData, null, 2)],
            {
                type: "application/json;charset=utf-8"
            }
        );

        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;
        link.download = "nutrition_analysis.json";

        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);

        URL.revokeObjectURL(url);
    });

});
