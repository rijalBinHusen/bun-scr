  export function formatDateToIDLocale(date: Date) {
    if (!(date instanceof Date)) {
      return "Invalid Date";
    }
  
    return date.toLocaleString('id-ID', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false, // Use 24-hour format
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, // Use the browser's local timezone
      });
  }

  export function formatDateOnlyToIDLocale(date: Date) {
    if (!(date instanceof Date)) {
      return "Invalid Date";
    }
  
    return date.toLocaleString('id-ID', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      });
  }

  export function formatDateToDDMMM(date: Date) {
    const month = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Aug', 'Sept', 'Oct', 'Nov', 'Des'];
    return `${date.getDate()} ${month[date.getMonth()]}`
  }

  export function formatDateToYYYYMMDD(date: Date) {
    return date.getFullYear() + "-" + convertNumberto2Digit(date.getMonth() + 1) + "-" +  convertNumberto2Digit(date.getDate())
  }

// function which wait promise for specific second
export function waitFor(seconds: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, seconds * 1000));
};

export function convertNumberto2Digit(n: number) {
  return n  > 9 ? n : "0" + n;
}

export function getWeekNumber(yourDate: string|Date) {
    // get today
    let currentdate = new Date(yourDate);
    // get the 1 january day
    var oneJan = new Date(currentdate.getFullYear(), 0, 1);
    // get the number of today (currentdate - oneJan) would be epoch number and divide 1 day epoch number
    var numberOfDays = Math.floor((currentdate.getTime() - oneJan.getTime()) / (24 * 60 * 60 * 1000));
    // get the number of day + 1 + number of days and divide 1 week ( 170 / 7)
    return Math.ceil((currentdate.getDay() + 1 + numberOfDays) / 7);
}