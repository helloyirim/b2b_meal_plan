      function showPage(id) {
        const menuKey = getMenuKeyForPage(id);
        if (menuKey && !requireMenuPermission(menuKey, "read")) return false;

        document
          .querySelectorAll(".page")
          .forEach((p) => p.classList.remove("active"));
        document
          .querySelectorAll(".nav-item")
          .forEach((n) => n.classList.remove("active"));

        document.getElementById(id).classList.add("active");
        applyPagePermissionState(id);

        if (id === "page-management-goals") {
          document.getElementById("nav-management-goals")?.classList.add("active");
          loadActiveManagementGoal();
        }
        if (id === "page-generate") {
          document.getElementById("nav-meal-main").classList.add("active");
          document.getElementById("nav-gen").classList.add("active");
          initGrid();
          populateLibBrandFilter();
          renderLib();
        }
        if (id === "page-calendar") {
          document.getElementById("nav-calendar").classList.add("active");
          initDeliveryCalendarPage();
        }
        if (id === "page-sales") {
          document.getElementById("nav-sales-main").classList.add("active");

          const activeNav = document.getElementById(`nav-sales-${currentSalesChannel}`);
          if (activeNav) activeNav.classList.add("active");
        }
        if (id === "page-product-daily-sales") {
          document
            .getElementById("nav-sales-main")
            ?.classList.add("active");

          document
            .getElementById("nav-sales-product-daily")
            ?.classList.add("active");
        }
        if (id === "page-channel-daily-sales") {
          document
            .getElementById("nav-sales-main")
            ?.classList.add("active");

          document
            .getElementById("nav-sales-channel-daily")
            ?.classList.add("active");
        }
        if (id === "page-history") {
          document.getElementById("nav-meal-main").classList.add("active");
          document.getElementById("nav-his").classList.add("active");
          renderHistoryList();
        }
        if (id === "page-settings") {
          document.getElementById("nav-meal-main").classList.add("active");
          document.getElementById("nav-set").classList.add("active");
          renderMgmt();
        }
        if (id === "page-admin") {
          if (!isAdmin()) {
            alert("관리자만 접근 가능합니다.");
            const fallbackPage = getFirstAccessiblePage();
            if (fallbackPage) showPage(fallbackPage);
            return;
          }

          document
            .getElementById("nav-admin")
            ?.classList.add("active");

          showAdminTab("account");
        }

        return true;
      }

      function showAdminTab(tabName = "account") {
        if (!isAdmin()) {
          alert("관리자만 접근 가능합니다.");
          return;
        }
        const accountButton = document.getElementById(
          "adminTabAccountButton"
        );

        const salesButton = document.getElementById(
          "adminTabSalesButton"
        );

        const accountContent = document.getElementById(
          "adminTabAccount"
        );

        const salesContent = document.getElementById(
          "adminTabSales"
        );

        const managementGoalsButton = document.getElementById(
          "adminTabManagementGoalsButton"
        );

        const managementGoalsContent = document.getElementById(
          "adminTabManagementGoals"
        );
        const activityLogsButton = document.getElementById("adminTabActivityLogsButton");
        const activityLogsContent = document.getElementById("adminTabActivityLogs");

        if (
          !accountButton ||
          !salesButton ||
          !managementGoalsButton ||
          !accountContent ||
          !salesContent ||
          !managementGoalsContent ||
          !activityLogsButton ||
          !activityLogsContent
        ) {
          return;
        }

        if (
          managementGoalsContent.classList.contains("active") &&
          tabName !== "management-goals" &&
          !canLeaveAdminManagementGoals()
        ) {
          return;
        }

        const isSalesTab = tabName === "sales";
        const isManagementGoalsTab = tabName === "management-goals";
        const isActivityLogsTab = tabName === "activity-logs";

        accountButton.classList.toggle(
          "active",
          !isSalesTab && !isManagementGoalsTab && !isActivityLogsTab
        );

        salesButton.classList.toggle(
          "active",
          isSalesTab
        );

        managementGoalsButton.classList.toggle(
          "active",
          isManagementGoalsTab
        );
        activityLogsButton.classList.toggle("active", isActivityLogsTab);

        accountContent.classList.toggle(
          "active",
          !isSalesTab && !isManagementGoalsTab && !isActivityLogsTab
        );

        salesContent.classList.toggle(
          "active",
          isSalesTab
        );

        managementGoalsContent.classList.toggle(
          "active",
          isManagementGoalsTab
        );
        activityLogsContent.classList.toggle("active", isActivityLogsTab);

        if (isSalesTab) {
          renderAdminSalesProducts();
          renderAdminSalesChannels();

          const originalChannelId =
            document.getElementById(
              "adminSalesChannelOriginalId"
            )?.value;

          if (!originalChannelId) {
            const sortOrderInput =
              document.getElementById(
                "adminSalesChannelSortOrder"
              );

            if (sortOrderInput) {
              sortOrderInput.value =
                getNextSalesChannelSortOrder();
            }
          }
        } else if (isManagementGoalsTab) {
          initAdminManagementGoalsPage();
        } else if (isActivityLogsTab) {
          initActivityLogsPage();
        } else {
          renderAdminUsers();
        }
      }
